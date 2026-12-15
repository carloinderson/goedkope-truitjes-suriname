import { useState } from "react";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/base/buttons/button";
import { api } from "@/lib";

export function Login({ onLogin }: { onLogin: (naam: string) => void }) {
  const [naam, setNaam] = useState(() => localStorage.getItem("gts:naam") ?? "");
  const [code, setCode] = useState("");
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBezig(true); setFout("");
    try {
      const r = await api<{ naam: string }>("/login", { body: { naam, code } });
      localStorage.setItem("gts:naam", r.naam);
      onLogin(r.naam);
    } catch (err) { setFout((err as Error).message); } finally { setBezig(false); }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-background-secondary-default p-5">
      <form onSubmit={submit} className="flex w-full max-w-[400px] flex-col gap-5 rounded-3xl border border-border-table bg-background-primary-default p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <img src="/favicon.png" alt="" className="size-14 rounded-2xl" />
          <div>
            <h1 className="text-title-2-semibold text-text-primary">Teamdashboard</h1>
            <p className="mt-1 text-body-regular text-text-secondary">Goedkope Truitjes Suriname</p>
          </div>
        </div>
        <Input label="Je naam" value={naam} onChange={setNaam} autoComplete="given-name" isRequired placeholder="Bijv. Latrell" />
        <Input label="Toegangscode" type="password" value={code} onChange={setCode} autoComplete="current-password" isRequired isInvalid={!!fout} errorMessage={fout} />
        <Button type="submit" disabled={bezig || !naam.trim() || !code} className="w-full">{bezig ? "Bezig…" : "Inloggen"}</Button>
      </form>
    </div>
  );
}
