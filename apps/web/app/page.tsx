"use client";

import { useEffect, useState } from "react";
import { getManifest } from "@obg/dashboard/playlist";
import { mock } from "@obg/dashboard/fixtures";
import { Slide } from "@obg/dashboard/slides";

// Public demo is deliberately isolated from the API and repository.
const demo = getManifest(mock.servers, new Date(mock.updatedAt));

export default function PublicDemo() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const slide = demo.slides[index];
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (seconds >= slide.durationSeconds) {
      setIndex((value) => (value + 1) % demo.slides.length);
      setSeconds(0);
    }
  }, [seconds, slide.durationSeconds]);
  const next = () => { setIndex((value) => (value + 1) % demo.slides.length); setSeconds(0); };

  return <main className="workspace">
    <header className="masthead"><a href="/" className="wordmark">obg<span> / kindle dashboard</span></a><a className="badge" href="/dashboard">PAINEL PRIVADO ↗</a></header>
    <section className="studio">
      <aside className="sidebar">
        <p className="eyebrow">DEMONSTRAÇÃO PÚBLICA / OPEN SOURCE</p>
        <h1>Menos tela.<br />Mais presença.</h1>
        <p className="intro">Um Kindle antigo. Um novo ponto de vista para o seu dia. Explore a demonstração — todos os dados abaixo são fictícios.</p>
        <div className="section-label"><span>PLAYLIST DEMO</span><span>{String(demo.slides.length).padStart(2, "0")} SLIDES</span></div>
        <nav aria-label="Selecionar slide">{demo.slides.map((item, i) =>
          <button key={item.id} className={`slide-choice ${i === index ? "selected" : ""}`} aria-pressed={i === index} onClick={() => { setIndex(i); setSeconds(0); }}>
            <span className="choice-number">{String(i + 1).padStart(2, "0")}</span><span>{item.title}</span><span className="duration">{item.durationSeconds}s</span>
          </button>)}</nav>
        <div className="controls"><button className="play" onClick={() => setPlaying(!playing)}>{playing ? "Ⅱ Pausar rotação" : "▶ Iniciar rotação"}</button><button className="next" aria-label="Próximo slide" onClick={next}>→</button></div>
        <div className="progress" role="progressbar" aria-label="Tempo do slide" aria-valuemin={0} aria-valuemax={slide.durationSeconds} aria-valuenow={Math.min(seconds, slide.durationSeconds)}><div style={{ width: `${seconds / slide.durationSeconds * 100}%` }} /></div>
        <p className="rotation-note">{playing ? `Próximo slide em ${Math.max(0, slide.durationSeconds - seconds)}s` : "Rotação pausada. Escolha uma tela para explorar."}</p>
        <div className="device-note"><span className="status-dot" /><div><strong>Kindle Touch / D01200</strong><p>800 × 600 px · paisagem · escala de cinza</p></div></div>
        <p className="mock-note">SEMPRE MOCKADO.<br />Esta página nunca consulta telemetria, banco ou APIs privadas. Hosts reais aparecem apenas no painel autenticado e no Kindle.</p>
      </aside>
      <section className="preview-area" aria-label="Pré-visualização e-ink">
        <div className="preview-label"><span>DEMO / {String(index + 1).padStart(2, "0")}</span><span>FIXTURES LOCAIS · SEM API KEY</span></div>
        <div className="device"><div className="screen">
          <svg className="demo-slide" width="800" height="600" viewBox="0 0 800 600" role="img" aria-label={`Slide demonstrativo ${slide.title}`}>
            <foreignObject width="800" height="600"><Slide id={slide.id} data={mock} servers={mock.servers} playlist={demo.slides} now={new Date(mock.updatedAt)} /></foreignObject>
          </svg>
        </div><span className="device-brand">kindle</span><span className="home-button" /></div>
        <p className="preview-caption">Mesmo sistema visual dos PNGs privados. Aqui, somente dados fictícios.</p>
      </section>
    </section>
    <footer className="footer"><span>FEITO PARA DURAR. ABERTO PARA MUDAR.</span><span>DEMO PÚBLICA / TELEMETRIA PRIVADA</span></footer>
  </main>;
}
