"use client";

import { useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/i18n/locale-provider";
import { useTournamentStore } from "@/lib/storage/use-tournament-store";
import { compressLogoFile } from "@/lib/logo-compress";
import { BRANDING_LINKS, normalizeTournamentBranding, type TournamentBranding } from "@/lib/tournament/branding";
import type { Tournament } from "@/lib/tournament/types";

export function TournamentBrandingForm({ tournament }: { tournament: Tournament }) {
  const { t } = useLocale();
  const { acceptTournament, refreshTournament } = useTournamentStore();
  const [values, setValues] = useState<TournamentBranding>(() => tournament.branding ?? {});
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);
  const lock = useRef(false);
  const upload = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  function edited() {
    setStatus("idle");
    setError("");
    setInvalid(null);
  }

  function showInvalid(field: string) {
    setInvalid(field);
    const link = BRANDING_LINKS.find((item) => item === field);
    setError(link ? t("brand.invalidLink", { name: t(`brand.${link}`) })
      : t(field === "logoDataUrl" ? "brand.invalidLogo" : "brand.invalidFields"));
  }

  async function pickLogo(file?: File) {
    if (!file) return;
    const run = ++upload.current;
    edited();
    setReading(true);
    const result = await compressLogoFile(file, { maxEdge: 384, preserveTransparency: true });
    if (run !== upload.current) return;
    setReading(false);
    if (!result.ok) {
      if (inputRef.current) inputRef.current.value = "";
      setInvalid("logoDataUrl");
      setError(t(result.error === "size" ? "brand.logoSize" : "brand.invalidLogo"));
    } else {
      setValues((current) => ({ ...current, logoDataUrl: result.dataUrl }));
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || reading) return;
    edited();
    const clean = normalizeTournamentBranding(values);
    if (!clean.ok) { showInvalid(clean.field); return; }
    lock.current = true;
    setStatus("saving");
    try {
      const response = await fetch(`/api/tournaments/${encodeURIComponent(tournament.id)}/branding`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branding: clean.branding, expectedUpdatedAt: tournament.updatedAt }),
      });
      if (response.status === 409) {
        setError(t("brand.conflict"));
        await refreshTournament(tournament.id);
        return;
      }
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { field?: string };
        if (data.field) showInvalid(data.field);
        else setError(t("brand.saveFailed"));
        return;
      }
      const result = (await response.json()) as { tournament: Tournament };
      acceptTournament(result.tournament);
      setValues(result.tournament.branding ?? {});
      setStatus("saved");
      if (inputRef.current) inputRef.current.value = "";
    } catch {
      setError(t("brand.saveFailed"));
    } finally {
      lock.current = false;
      setStatus((state) => state === "saving" ? "idle" : state);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} noValidate className="space-y-4">
      <h2 className="text-xl font-semibold">{t("brand.title")}</h2>
      <p>{t("brand.help")}</p>
      <fieldset disabled={status === "saving"} className="space-y-4">
        <legend className="sr-only">{t("brand.title")}</legend>
        <div className="space-y-2">
          <Label htmlFor={`${formId}-logo`}>{t("brand.logo")}</Label>
          <Input ref={inputRef} id={`${formId}-logo`} type="file" accept="image/png,image/jpeg,image/webp"
            aria-invalid={invalid === "logoDataUrl"} aria-describedby={`${formId}-logo-help`}
            className="min-h-11" onChange={(event) => void pickLogo(event.target.files?.[0])} />
          <p id={`${formId}-logo-help`} className="text-sm">{t("brand.logoHelp")}</p>
          {values.logoDataUrl && (
            <div className="flex flex-wrap items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={values.logoDataUrl} alt={t("brand.previewLogo")} className="size-24 rounded-md bg-[var(--tf-foam)] object-contain" />
              <Button variant="outline" type="button" className="min-h-11" onClick={() => {
                upload.current++;
                setReading(false);
                setValues((current) => ({ ...current, logoDataUrl: undefined }));
                if (inputRef.current) inputRef.current.value = "";
                edited();
              }}>{t("brand.removeLogo")}</Button>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${formId}-organizer`}>{t("brand.organizer")}</Label>
          <Input id={`${formId}-organizer`} className="min-h-11" maxLength={100}
            value={values.organizer ?? ""} aria-invalid={invalid === "organizer"}
            onChange={(event) => { setValues({ ...values, organizer: event.target.value }); edited(); }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${formId}-description`}>{t("brand.description")}</Label>
          <textarea id={`${formId}-description`} maxLength={600} rows={4}
            className="w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline focus-visible:outline-2"
            value={values.description ?? ""} aria-invalid={invalid === "description"}
            onChange={(event) => { setValues({ ...values, description: event.target.value }); edited(); }} />
        </div>
        <fieldset className="space-y-3">
          <legend className="font-semibold">{t("brand.links")}</legend>
          <p className="text-sm">{t("brand.linkHelp")}</p>
          {BRANDING_LINKS.map((link) => (
            <div className="space-y-2" key={link}>
              <Label htmlFor={`${formId}-${link}`}>{t(`brand.${link}`)}</Label>
              <Input id={`${formId}-${link}`} inputMode="url" maxLength={500}
                autoCapitalize="off" spellCheck={false} aria-invalid={invalid === link}
                className="min-h-11" value={values.links?.[link] ?? ""}
                onChange={(event) => { setValues({ ...values, links: { ...values.links, [link]: event.target.value } }); edited(); }}
              />
            </div>
          ))}
        </fieldset>
        <Button type="submit" className="min-h-11" disabled={reading || status === "saving"}>
          {t(status === "saving" ? "brand.saving" : "brand.save")}
        </Button>
      </fieldset>
      {status === "saved" && <p role="status">{t("brand.saved")}</p>}
      {error && <p role="alert" className="font-medium text-[var(--tf-danger)]">{error}</p>}
    </form>
  );
}
