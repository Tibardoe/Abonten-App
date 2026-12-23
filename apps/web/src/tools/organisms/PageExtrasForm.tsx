"use client";

import { savePageExtras } from "@/actions/tools/savePageExtras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { TOOL_LIMITS } from "@abonten/core/tools/rules";
import type {
  PageExtrasManage,
  PageFaq,
  PageLink,
} from "@abonten/types/toolsType";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { IoAdd, IoArrowDown, IoArrowUp, IoTrashOutline } from "react-icons/io5";
import { toolKeys } from "../toolKeys";

type Row<T> = T & { key: string };

const withKeys = <T,>(items: T[]): Row<T>[] =>
  items.map((item) => ({ ...item, key: crypto.randomUUID() }));

function move<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * The links and common questions of one page (docs/architecture/
 * business-tools.md). Links (https, or a WhatsApp number, which
 * becomes its wa.me link) are for a profile or a place; questions for
 * those and for events. Saved together; the service checks every rule
 * again and words what it refuses.
 */
export default function PageExtrasForm({ data }: { data: PageExtrasManage }) {
  const t = useTranslations("tools");
  const toast = useToast();
  const qc = useQueryClient();
  const formId = useId();
  const withLinks = data.ownerKind !== "event";
  const [links, setLinks] = useState(() => withKeys<PageLink>(data.links));
  const [faqs, setFaqs] = useState(() => withKeys<PageFaq>(data.faqs));

  const strip = <T,>(rows: Row<T>[]): T[] =>
    rows.map(({ key: _key, ...rest }) => rest as T);
  const dirty =
    JSON.stringify({ links: strip(links), faqs: strip(faqs) }) !==
    JSON.stringify({ links: data.links, faqs: data.faqs });

  const save = useMutation({
    mutationFn: async () =>
      savePageExtras({
        ownerKind: data.ownerKind,
        ownerId: data.ownerId,
        links: withLinks
          ? strip(links).map((l) => ({
              label: l.label.trim(),
              url: l.url.trim(),
            }))
          : undefined,
        faqs: strip(faqs).map((f) => ({
          question: f.question.trim(),
          answer: f.answer.trim(),
        })),
      }),
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.setQueryData(
          toolKeys.pageExtrasManage(data.ownerKind, data.ownerId),
          res,
        );
        void qc.invalidateQueries({
          queryKey: toolKeys.pageExtras(data.ownerKind, data.ownerId),
        });
        setLinks(withKeys(res.data.links));
        setFaqs(withKeys(res.data.faqs));
        toast.success(t("page.saved"));
      } else {
        toast.error(res.message ?? t("page.couldNotSave"));
      }
    },
    onError: () => toast.error(t("page.couldNotSave")),
  });

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {withLinks ? (
        <section className="space-y-3">
          <div className="space-y-1">
            <h2 className="font-semibold">{t("page.linksTitle")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("page.linksHint", { max: data.maxLinks })}
            </p>
          </div>
          {links.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("page.noLinks")}</p>
          ) : (
            <ol className="space-y-3">
              {links.map((link, index) => (
                <li
                  key={link.key}
                  className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_2fr_auto]"
                >
                  <div className="space-y-1">
                    <Label htmlFor={`${formId}-label-${link.key}`}>
                      {t("page.linkLabel")}
                    </Label>
                    <Input
                      id={`${formId}-label-${link.key}`}
                      value={link.label}
                      maxLength={TOOL_LIMITS.linkLabelMax}
                      placeholder={t("page.linkLabelPlaceholder")}
                      onChange={(e) =>
                        setLinks((rows) =>
                          rows.map((row) =>
                            row.key === link.key
                              ? { ...row, label: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${formId}-url-${link.key}`}>
                      {t("page.linkUrl")}
                    </Label>
                    <Input
                      id={`${formId}-url-${link.key}`}
                      value={link.url}
                      inputMode="url"
                      maxLength={TOOL_LIMITS.linkUrlMax}
                      placeholder={t("page.linkUrlPlaceholder")}
                      onChange={(e) =>
                        setLinks((rows) =>
                          rows.map((row) =>
                            row.key === link.key
                              ? { ...row, url: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </div>
                  <RowButtons
                    index={index}
                    count={links.length}
                    onMove={(to) => setLinks((rows) => move(rows, index, to))}
                    onRemove={() =>
                      setLinks((rows) => rows.filter((r) => r.key !== link.key))
                    }
                  />
                </li>
              ))}
            </ol>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={links.length >= data.maxLinks}
            onClick={() =>
              setLinks((rows) => [
                ...rows,
                { label: "", url: "", key: crypto.randomUUID() },
              ])
            }
          >
            <IoAdd aria-hidden />
            {t("page.addLink")}
          </Button>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="font-semibold">{t("page.faqsTitle")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("page.faqsHint", { max: data.maxFaqs })}
          </p>
        </div>
        {faqs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("page.noFaqs")}</p>
        ) : (
          <ol className="space-y-3">
            {faqs.map((faq, index) => (
              <li
                key={faq.key}
                className="space-y-2 rounded-xl border border-border p-3"
              >
                <div className="space-y-1">
                  <Label htmlFor={`${formId}-q-${faq.key}`}>
                    {t("page.question")}
                  </Label>
                  <Input
                    id={`${formId}-q-${faq.key}`}
                    value={faq.question}
                    maxLength={TOOL_LIMITS.faqQuestionMax}
                    placeholder={t("page.questionPlaceholder")}
                    onChange={(e) =>
                      setFaqs((rows) =>
                        rows.map((row) =>
                          row.key === faq.key
                            ? { ...row, question: e.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${formId}-a-${faq.key}`}>
                    {t("page.answer")}
                  </Label>
                  <Textarea
                    id={`${formId}-a-${faq.key}`}
                    value={faq.answer}
                    rows={3}
                    maxLength={TOOL_LIMITS.faqAnswerMax}
                    onChange={(e) =>
                      setFaqs((rows) =>
                        rows.map((row) =>
                          row.key === faq.key
                            ? { ...row, answer: e.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </div>
                <RowButtons
                  index={index}
                  count={faqs.length}
                  onMove={(to) => setFaqs((rows) => move(rows, index, to))}
                  onRemove={() =>
                    setFaqs((rows) => rows.filter((r) => r.key !== faq.key))
                  }
                />
              </li>
            ))}
          </ol>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={faqs.length >= data.maxFaqs}
          onClick={() =>
            setFaqs((rows) => [
              ...rows,
              { question: "", answer: "", key: crypto.randomUUID() },
            ])
          }
        >
          <IoAdd aria-hidden />
          {t("page.addFaq")}
        </Button>
      </section>

      <div className="flex justify-end border-t border-border pt-4">
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending ? t("page.saving") : t("page.save")}
        </Button>
      </div>
    </form>
  );
}

function RowButtons({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("tools");
  return (
    <div className="flex items-end justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("page.moveUp")}
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        <IoArrowUp aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("page.moveDown")}
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        <IoArrowDown aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("page.remove")}
        onClick={onRemove}
      >
        <IoTrashOutline aria-hidden />
      </Button>
    </div>
  );
}
