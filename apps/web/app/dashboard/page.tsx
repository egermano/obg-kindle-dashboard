"use client";

import { useEffect, useRef, useState } from "react";
import type { Manifest } from "@obg/dashboard";

export default function Home() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const [readToken, setReadToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const imageRef = useRef("");
  const slides = manifest?.slides ?? [];
  const index = Math.max(0, slides.findIndex((slide) => slide.id === selectedId));
  const slide = slides[index];

  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch("/api/manifest", {
          headers: readToken ? { "X-API-Key": readToken } : {},
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error(response.status === 401 ? "Informe a API key para abrir este dashboard." : "API indisponível. Confira OBG_KD_API_KEY no servidor. Mantendo a última playlist.");
        const next: Manifest = await response.json();
        if (next.version !== 1 || next.width !== 800 || next.height !== 600 || !Array.isArray(next.slides) || !next.slides.length) throw new Error("Manifesto incompatível.");
        if (next.slides.some((slide) => !/^\/api\/slides\/[a-z0-9-]+$/.test(slide.image) || !Number.isFinite(slide.durationSeconds) || slide.durationSeconds < 1)) throw new Error("Manifesto inválido.");
        setManifest(next);
        setError("");
      } catch (error) {
        if (!controller.signal.aborted) setError((error as Error).message);
      } finally { busy = false; }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [readToken]);

  useEffect(() => { setSeconds(0); }, [slide?.id]);
  useEffect(() => {
    if (!playing || !slide) return;
    const timer = setInterval(() => setSeconds((elapsed) => elapsed + 1), 1000);
    return () => clearInterval(timer);
  }, [playing, slide?.id]);
  useEffect(() => {
    if (slide && seconds >= slide.durationSeconds) {
      setSelectedId(slides[(index + 1) % slides.length].id);
      setSeconds(0);
    }
  }, [seconds, slide, slides, index]);

  useEffect(() => {
    if (!slide) return;
    const controller = new AbortController();
    async function refreshImage() {
      try {
        const response = await fetch(slide.image, {
          headers: readToken ? { "X-API-Key": readToken } : {},
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/png")) throw new Error("Imagem indisponível. Mantendo a última imagem válida.");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        if (imageRef.current) URL.revokeObjectURL(imageRef.current);
        imageRef.current = url;
        setImageUrl(url);
        setImageError("");
      } catch (error) {
        if (!controller.signal.aborted) setImageError((error as Error).message);
      }
    }
    void refreshImage();
    return () => controller.abort();
  }, [slide?.image, manifest?.generatedAt, readToken]);
  useEffect(() => () => { if (imageRef.current) URL.revokeObjectURL(imageRef.current); }, []);

  function nextSlide() {
    if (slides.length) setSelectedId(slides[(index + 1) % slides.length].id);
    setSeconds(0);
  }

  return <main className="workspace">
    <header className="masthead"><a href="/" className="wordmark">obg<span> / kindle dashboard</span></a><span className="badge">PAINEL PRIVADO · API KEY</span></header>
    <section className="studio">
      <aside className="sidebar">
        <p className="eyebrow">SEU DESK, SEM RUÍDO</p>
        <h1>Menos tela.<br />Mais presença.</h1>
        <p className="intro">Novos servidores entram na playlist automaticamente. Sem deploy. Sem configurar o Kindle.</p>
        <form className="access-form" onSubmit={(event) => { event.preventDefault(); setReadToken(tokenInput); setManifest(null); setSelectedId(""); setImageUrl(""); if (imageRef.current) URL.revokeObjectURL(imageRef.current); imageRef.current = ""; }}>
          <label htmlFor="read-token">API KEY / ACESSO AOS DADOS</label>
          <div><input id="read-token" type="password" autoComplete="off" value={tokenInput} onChange={(event) => setTokenInput(event.target.value)} placeholder="X-API-Key" /><button type="submit">Conectar</button></div>
        </form>
        {error && <p className="api-error" role="alert">{error}</p>}
        <div className="section-label"><span>PLAYLIST DINÂMICA</span><span>{String(slides.length).padStart(2, "0")} SLIDES</span></div>
        <nav aria-label="Selecionar slide">{slides.map((item, i) =>
          <button key={item.id} className={`slide-choice ${index === i ? "selected" : ""}`} aria-pressed={index === i} onClick={() => { setSelectedId(item.id); setSeconds(0); }}>
            <span className="choice-number">{String(i + 1).padStart(2, "0")}</span><span>{item.title}</span><span className="duration">{item.durationSeconds}s</span>
          </button>)}</nav>
        <div className="controls"><button className="play" disabled={!slide} onClick={() => setPlaying(!playing)}>{playing ? "Ⅱ Pausar rotação" : "▶ Iniciar rotação"}</button><button className="next" disabled={!slide} aria-label="Próximo slide" onClick={nextSlide}>→</button></div>
        <div className="progress" role="progressbar" aria-label="Tempo do slide" aria-valuemin={0} aria-valuemax={slide?.durationSeconds ?? 60} aria-valuenow={Math.min(seconds, slide?.durationSeconds ?? 60)}><div style={{ width: `${seconds / (slide?.durationSeconds ?? 60) * 100}%` }} /></div>
        <p className="rotation-note">{playing && slide ? `Próximo slide em ${Math.max(0, slide.durationSeconds - seconds)}s` : "Rotação pausada. Escolha uma tela para explorar."}</p>
        <div className="device-note"><span className="status-dot" /><div><strong>Kindle Touch / D01200</strong><p>800 × 600 px · paisagem · escala de cinza</p></div></div>
        <p className="mock-note">PAINEL PRIVADO / DURABLE OBJECTS<br />Clima e agenda sincronizados a cada 10 minutos. Consumo consultado diretamente nos provedores. Chave mantida apenas na memória desta aba.</p>
        <a className="badge" href="/settings/calendar">CONECTAR GOOGLE CALENDAR ↗</a>
      </aside>
      <section className="preview-area" aria-label="Pré-visualização e-ink">
        <div className="preview-label"><span>PRÉ-VISUALIZAÇÃO / {slide ? String(index + 1).padStart(2, "0") : "—"}</span>{imageUrl && <a href={imageUrl} target="_blank" rel="noreferrer">Abrir PNG ↗</a>}</div>
        {imageError && <p className="api-error" role="alert">{imageError}</p>}
        <div className="device"><div className="screen">{imageUrl ? <img src={imageUrl} alt={`Slide ${slide?.title ?? "em cache"}`} width={800} height={600} /> : <p className="loading-preview">Aguardando manifesto e imagem…</p>}</div><span className="device-brand">kindle</span><span className="home-button" /></div>
        <p className="preview-caption">A mesma imagem que o Kindle vai receber. Sem navegador no aparelho.</p>
      </section>
    </section>
    <footer className="footer"><span>FEITO PARA DURAR. ABERTO PARA MUDAR.</span><span>MANIFESTO ATUALIZADO A CADA 15 SEGUNDOS</span></footer>
  </main>;
}
