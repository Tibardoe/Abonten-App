import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useQueryView } from "@/lib/useQueryView";
import { TOOL_LIMITS, normalizePageLink } from "@abonten/core/tools/rules";
import type { PageExtrasManage, PageOwnerKind } from "@abonten/types/toolsType";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Field,
  Icon,
  Input,
  Overline,
  hapticSuccess,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { usePageExtrasManage, useSavePageExtras } from "./useTools";

// A page's links and questions (docs/architecture/business-tools.md):
// up to 6 labelled links on a profile or a place (https only; a WhatsApp
// number becomes its wa.me link) and up to 10 questions people ask on an
// event, a place or a profile. The same rules as the server are checked
// here first so a mistake is worded next to its field; the server checks
// them all again.

type LinkDraft = { key: number; label: string; url: string };
type FaqDraft = { key: number; question: string; answer: string };

let seq = 0;
const nextKey = () => {
  seq += 1;
  return seq;
};

function linkError(
  draft: LinkDraft,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  const label = draft.label.trim();
  if (!label && !draft.url.trim()) return t("page.linkEmpty");
  if (!label) return t("page.linkNeedsLabel");
  if (label.length > TOOL_LIMITS.linkLabelMax) {
    return t("page.linkLabelTooLong", { max: TOOL_LIMITS.linkLabelMax });
  }
  if (!normalizePageLink(draft.url)) return t("page.linkInvalid");
  return null;
}

function faqError(
  draft: FaqDraft,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  const q = draft.question.trim();
  const a = draft.answer.trim();
  if (q.length < TOOL_LIMITS.faqQuestionMin) {
    return t("page.questionTooShort", { min: TOOL_LIMITS.faqQuestionMin });
  }
  if (!a) return t("page.answerNeeded");
  return null;
}

function MoveButtons({
  index,
  count,
  onMove,
  onRemove,
  removeLabel,
}: {
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  const t = useTranslations("toolsApp");
  return (
    <View className="flex-row items-center gap-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("page.moveUp")}
        disabled={index === 0}
        hitSlop={6}
        onPress={() => onMove(-1)}
        className={`p-1.5 ${index === 0 ? "opacity-30" : "active:opacity-60"}`}
      >
        <Icon name="arrow-up" size={18} tone="muted" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("page.moveDown")}
        disabled={index === count - 1}
        hitSlop={6}
        onPress={() => onMove(1)}
        className={`p-1.5 ${index === count - 1 ? "opacity-30" : "active:opacity-60"}`}
      >
        <Icon name="arrow-down" size={18} tone="muted" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        hitSlop={6}
        onPress={onRemove}
        className="p-1.5 active:opacity-60"
      >
        <Icon name="trash-outline" size={18} tone="destructive" />
      </Pressable>
    </View>
  );
}

function move<T>(list: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function EditorBody({
  extras,
  ownerKind,
  ownerId,
}: {
  extras: PageExtrasManage;
  ownerKind: PageOwnerKind;
  ownerId: string;
}) {
  const t = useTranslations("toolsApp");
  const toast = useToast();
  const save = useSavePageExtras();
  const withLinks = ownerKind !== "event";

  const fromServer = useMemo(
    () => ({
      links: extras.links.map((l) => ({
        key: nextKey(),
        label: l.label,
        url: l.url,
      })),
      faqs: extras.faqs.map((f) => ({
        key: nextKey(),
        question: f.question,
        answer: f.answer,
      })),
    }),
    [extras],
  );
  const [links, setLinks] = useState<LinkDraft[]>(fromServer.links);
  const [faqs, setFaqs] = useState<FaqDraft[]>(fromServer.faqs);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A fresh answer from the server (after a save) becomes the draft.
  const seen = useRef(extras);
  useEffect(() => {
    if (seen.current === extras) return;
    seen.current = extras;
    setLinks(fromServer.links);
    setFaqs(fromServer.faqs);
    setShowErrors(false);
  }, [extras, fromServer]);

  const dirty =
    JSON.stringify(links.map(({ label, url }) => ({ label, url }))) !==
      JSON.stringify(extras.links.map(({ label, url }) => ({ label, url }))) ||
    JSON.stringify(
      faqs.map(({ question, answer }) => ({ question, answer })),
    ) !==
      JSON.stringify(
        extras.faqs.map(({ question, answer }) => ({ question, answer })),
      );

  const linkErrors = links.map((l) => linkError(l, t));
  const faqErrors = faqs.map((f) => faqError(f, t));
  const valid =
    (!withLinks || linkErrors.every((e) => e === null)) &&
    faqErrors.every((e) => e === null);

  async function onSave() {
    setShowErrors(true);
    setError(null);
    if (!valid) return;
    try {
      const res = await save.mutateAsync({
        ownerKind,
        ownerId,
        ...(withLinks
          ? {
              links: links.map((l) => ({
                label: l.label.trim(),
                url: normalizePageLink(l.url) ?? l.url.trim(),
              })),
            }
          : {}),
        faqs: faqs.map((f) => ({
          question: f.question.trim(),
          answer: f.answer.trim(),
        })),
      });
      if (res.status !== 200) {
        setError(res.message ?? t("page.couldNotSave"));
        return;
      }
      hapticSuccess();
      toast.success(t("page.saved"));
    } catch {
      setError(t("checkConnection"));
    }
  }

  function confirmRemove(onYes: () => void) {
    Alert.alert(t("page.removeTitle"), undefined, [
      { text: t("notNow"), style: "cancel" },
      { text: t("page.remove"), style: "destructive", onPress: onYes },
    ]);
  }

  return (
    <View className="gap-5">
      {withLinks ? (
        <View className="gap-3">
          <View className="gap-0.5">
            <Overline>{t("page.linksTitle")}</Overline>
            <AppText variant="meta">
              {t("page.linksBody", { max: extras.maxLinks })}
            </AppText>
          </View>
          {links.map((link, index) => (
            <Card key={link.key} className="gap-3">
              <View className="flex-row items-center justify-between">
                <AppText variant="label">
                  {t("page.linkNumber", { number: index + 1 })}
                </AppText>
                <MoveButtons
                  index={index}
                  count={links.length}
                  onMove={(by) => setLinks((l) => move(l, index, by))}
                  onRemove={() =>
                    confirmRemove(() =>
                      setLinks((l) => l.filter((x) => x.key !== link.key)),
                    )
                  }
                  removeLabel={t("page.removeLink")}
                />
              </View>
              <Field label={t("page.linkLabel")}>
                <Input
                  value={link.label}
                  onChangeText={(label) =>
                    setLinks((l) =>
                      l.map((x) => (x.key === link.key ? { ...x, label } : x)),
                    )
                  }
                  placeholder={t("page.linkLabelPlaceholder")}
                  maxLength={TOOL_LIMITS.linkLabelMax}
                />
              </Field>
              <Field
                label={t("page.linkUrl")}
                hint={t("page.linkUrlHint")}
                error={
                  showErrors ? (linkErrors[index] ?? undefined) : undefined
                }
              >
                <Input
                  value={link.url}
                  onChangeText={(url) =>
                    setLinks((l) =>
                      l.map((x) => (x.key === link.key ? { ...x, url } : x)),
                    )
                  }
                  placeholder={t("page.linkUrlPlaceholder")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  maxLength={TOOL_LIMITS.linkUrlMax}
                  invalid={showErrors && !!linkErrors[index]}
                />
              </Field>
            </Card>
          ))}
          {links.length < extras.maxLinks ? (
            <Button
              title={t("page.addLink")}
              variant="outline"
              leftIcon="add-outline"
              onPress={() =>
                setLinks((l) => [...l, { key: nextKey(), label: "", url: "" }])
              }
            />
          ) : (
            <AppText variant="caption">
              {t("page.linksFull", { max: extras.maxLinks })}
            </AppText>
          )}
        </View>
      ) : null}

      <View className="gap-3">
        <View className="gap-0.5">
          <Overline>{t("page.faqsTitle")}</Overline>
          <AppText variant="meta">
            {t("page.faqsBody", { max: extras.maxFaqs })}
          </AppText>
        </View>
        {faqs.map((faq, index) => (
          <Card key={faq.key} className="gap-3">
            <View className="flex-row items-center justify-between">
              <AppText variant="label">
                {t("page.questionNumber", { number: index + 1 })}
              </AppText>
              <MoveButtons
                index={index}
                count={faqs.length}
                onMove={(by) => setFaqs((l) => move(l, index, by))}
                onRemove={() =>
                  confirmRemove(() =>
                    setFaqs((l) => l.filter((x) => x.key !== faq.key)),
                  )
                }
                removeLabel={t("page.removeQuestion")}
              />
            </View>
            <Field label={t("page.question")}>
              <Input
                value={faq.question}
                onChangeText={(question) =>
                  setFaqs((l) =>
                    l.map((x) => (x.key === faq.key ? { ...x, question } : x)),
                  )
                }
                placeholder={t("page.questionPlaceholder")}
                maxLength={TOOL_LIMITS.faqQuestionMax}
              />
            </Field>
            <Field
              label={t("page.answer")}
              error={showErrors ? (faqErrors[index] ?? undefined) : undefined}
            >
              <Input
                value={faq.answer}
                onChangeText={(answer) =>
                  setFaqs((l) =>
                    l.map((x) => (x.key === faq.key ? { ...x, answer } : x)),
                  )
                }
                placeholder={t("page.answerPlaceholder")}
                multiline
                maxLength={TOOL_LIMITS.faqAnswerMax}
                style={{ minHeight: 80, textAlignVertical: "top" }}
                invalid={showErrors && !!faqErrors[index]}
              />
            </Field>
          </Card>
        ))}
        {faqs.length < extras.maxFaqs ? (
          <Button
            title={t("page.addQuestion")}
            variant="outline"
            leftIcon="add-outline"
            onPress={() =>
              setFaqs((l) => [
                ...l,
                { key: nextKey(), question: "", answer: "" },
              ])
            }
          />
        ) : (
          <AppText variant="caption">
            {t("page.faqsFull", { max: extras.maxFaqs })}
          </AppText>
        )}
      </View>

      {error ? (
        <View className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <AppText className="text-sm text-destructive">{error}</AppText>
        </View>
      ) : null}
      {showErrors && !valid ? (
        <AppText variant="small" tone="error">
          {t("page.fixMarked")}
        </AppText>
      ) : null}
      <Button
        title={t("page.save")}
        loading={save.isPending}
        loadingTitle={t("page.saving")}
        disabled={!dirty || save.isPending}
        fullWidth
        onPress={() => void onSave()}
      />
    </View>
  );
}

export function PageExtrasEditor({
  ownerKind,
  ownerId,
}: {
  ownerKind: PageOwnerKind;
  ownerId: string;
}) {
  const t = useTranslations("toolsApp");
  const q = usePageExtrasManage(ownerKind, ownerId);
  const view = useQueryView(q);
  const extras = q.data?.status === 200 ? q.data.data : null;

  if (q.data && q.data.status !== 200) {
    return (
      <EmptyState
        icon="alert-circle-outline"
        title={t("page.couldNotLoad")}
        description={q.data.message}
        actionLabel={t("retry")}
        onAction={() => q.refetch()}
      />
    );
  }
  if (!extras) {
    return (
      <QueryUnavailable
        view={view}
        subject={t("page.subject")}
        onRetry={() => q.refetch()}
      />
    );
  }
  return (
    <EditorBody
      key={`${ownerKind}:${ownerId}`}
      extras={extras}
      ownerKind={ownerKind}
      ownerId={ownerId}
    />
  );
}
