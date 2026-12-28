"use client";

import { useEffect, useState } from "react";

type Connection = { connected: boolean; needsAuthorization: boolean; updatedAt?: string; partial: boolean; failedCalendars: number; stale: boolean };
export default function CalendarSettings() {
  const [apiKey, setApiKey] = useState("");
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Connection | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useState(0);
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("oauth");
    if (result) {
      setMessage(result === "connected" ? "Conta conectada. A sincronização inicial foi agendada." : "Conexão não concluída. Verifique a conta, as permissões e a configuração.");
      window.history.replaceState(null, "", "/settings/calendar");
    }
  }, []);
  useEffect(() => {
    if (!apiKey) return;
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing) return;
      refreshing = true;
      try {
        const response = await fetch("/api/oauth/google", { headers: { "X-API-Key": apiKey }, cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 401 ? "API key inválida." : "Serviço de agenda indisponível. Tente novamente.");
        setStatus(await response.json());
      } catch (error) { if (!controller.signal.aborted) setMessage((error as Error).message); }
      finally { refreshing = false; }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [apiKey, validation]);
  async function changeConnection(disconnect = false) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(disconnect ? "/api/oauth/google" : "/api/oauth/google/start", {
        method: disconnect ? "DELETE" : "POST", headers: { "X-API-Key": apiKey }, cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Não foi possível concluir.");
      if (!disconnect) {
        const target = new URL(body.url);
        if (target.origin !== "https://accounts.google.com") throw new Error("Destino OAuth inválido.");
        window.location.assign(target.toString());
      } else {
        setStatus(null); setApiKey("");
        setMessage(body.revoked ? "Conta desconectada e autorização revogada." : "Dados locais removidos. A revogação no Google falhou; remova o acesso nas configurações da sua conta Google.");
      }
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="workspace calendar-settings">
    <header className="masthead"><a href="/" className="wordmark">obg<span> / integrações</span></a><a className="badge" href="/dashboard">VOLTAR AO DASHBOARD ↗</a></header>
    <section className="calendar-connect">
      <div><p className="eyebrow">01 / GOOGLE CALENDAR</p><h1>Seu dia.<br />Todas as agendas.</h1>
        <p className="intro">Compromissos de hoje, com origem identificada e sobreposições visíveis. Sincronização automática a cada 10 minutos.</p>
        <div className="calendar-domain">ACESSO À AGENDA <strong>CONTA GOOGLE VERIFICADA</strong></div>
      </div>
      <section className="calendar-card" aria-label="Conectar agenda">
        <p className="section-label">CONEXÃO PRIVADA / SOMENTE LEITURA</p>
        <h2>{status?.needsAuthorization ? "Reconecte sua conta." : status?.connected ? "Agenda conectada." : "Autorize uma vez."}</h2>
        <p>Não criamos, alteramos ou excluímos eventos. Sua API key fica apenas na memória desta aba; os tokens Google ficam criptografados no DO.</p>
        <form className="access-form" onSubmit={(event) => { event.preventDefault(); setMessage(""); setStatus(null); setApiKey(input); setValidation((value) => value + 1); }}>
          <label htmlFor="calendar-api-key">API KEY DO DASHBOARD</label>
          <div><input id="calendar-api-key" type="password" autoComplete="off" required value={input} onChange={(event) => setInput(event.target.value)} /><button type="submit" disabled={busy}>Validar</button></div>
        </form>
        {status && <div className="calendar-health">
          <strong>{status.needsAuthorization ? "AUTORIZAÇÃO NECESSÁRIA" : status.connected ? "GOOGLE CONECTADO" : "NENHUMA CONTA CONECTADA"}</strong>
          <p>{status.updatedAt ? `Última sincronização: ${new Date(status.updatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "Aguardando primeira sincronização."}</p>
          {status.stale && status.connected && <p>Dados aguardando atualização.</p>}
          {status.partial && <p>Atualização parcial: {status.failedCalendars} agenda(s) com falha.</p>}
        </div>}
        <button className="calendar-primary" disabled={!status || busy} onClick={() => void changeConnection()}>{busy ? "Processando…" : status?.connected ? "Reconectar com Google →" : "Conectar com Google →"}</button>
        {status?.connected && <button className="calendar-disconnect" disabled={busy} onClick={() => { if (window.confirm("Desconectar Google Calendar e remover os dados da agenda?")) void changeConnection(true); }}>Desconectar e remover dados</button>}
        {message && <p className="api-error" role="status">{message}</p>}
      </section>
    </section>
    <footer className="footer"><span>APENAS HOJE / AMERICA/SÃO_PAULO</span><span>TODAS AS AGENDAS COM PERMISSÃO DE LEITURA</span></footer>
  </main>;
}
