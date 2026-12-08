// Speech for the final chat, adapted from public/js/speech.js (copied, not shared): a queued TTS that never overlaps,
// can be muted at once, and speaks pt-BR or en-US; and a one-shot STT in pt-BR or en-US (Chrome; audio goes to Google).
// Chrome quirks handled defensively: voices load late, onend sometimes never fires (safety timer), long utterances can stop
// (text is split into sentences), speechSynthesis can get stuck paused (resume before speak).

export function createVoice(lang /* 'pt' | 'en' */, { onState = () => {}, log = () => {} } = {}) {
  const bcp = lang === 'en' ? 'en-US' : 'pt-BR';
  const synth = window.speechSynthesis || null;
  let voices = [], chosen = null, muted = false, queue = [], busy = false, gen = 0, current = null, lastCancel = 0;

  function pick() {
    const all = synth ? synth.getVoices() : [];
    const re = lang === 'en' ? /^en[-_]US/i : /^pt[-_]BR/i;
    const fam = lang === 'en' ? /^en/i : /^pt/i;
    voices = all.filter((v) => fam.test(v.lang));
    const score = (v) => (re.test(v.lang) ? 10 : 0) + (/google/i.test(v.name) ? 8 : 0) + (/natural|neural|online/i.test(v.name) ? 5 : 0) + (v.localService ? 0 : 1);
    const best = voices.slice().sort((a, b) => score(b) - score(a))[0] || null;
    if (best && (!chosen || chosen.name !== best.name)) { chosen = best; log('voice_chosen', { name: best.name, lang: best.lang }); }
  }
  if (synth) { pick(); try { synth.addEventListener('voiceschanged', pick); } catch (e) { synth.onvoiceschanged = pick; } }

  // Split into sentences of reasonable length (Chrome's Google voices can cut off after ~15 s).
  // Other voices (e.g. Edge's online Natural voices) get the whole line: each extra utterance adds a network pause.
  function chunks(text) {
    if (!(chosen && /google/i.test(chosen.name))) return [String(text).trim()].filter(Boolean);
    const parts = String(text).match(/[^.!?]+[.!?]+["”]?|[^.!?]+$/g) || [String(text)];
    return parts.map((s) => s.trim()).filter(Boolean);
  }

  async function speakOne(text, myGen) {
    // Chrome can drop an utterance queued right after cancel(); wait a moment.
    const since = Date.now() - lastCancel;
    if (since < 150) await new Promise((r) => setTimeout(r, 150 - since));
    return new Promise((resolve) => {
      if (!synth || muted || myGen !== gen) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = bcp; if (chosen) u.voice = chosen;
      u.rate = lang === 'en' ? 0.95 : 0.98; u.volume = 1;
      let done = false;
      const fin = () => { if (!done) { done = true; clearTimeout(safety); current = null; resolve(); } };
      const safety = setTimeout(fin, 3000 + text.length * 120);
      u.onend = fin; u.onerror = fin;
      current = u;
      try { if (synth.paused) synth.resume(); synth.speak(u); } catch (e) { fin(); }
    });
  }

  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const item = queue.shift();
      const myGen = gen;
      if (muted) continue;
      onState('speaking', item.tag);
      for (const c of chunks(item.text)) { if (myGen !== gen || muted) break; await speakOne(c, myGen); }
    }
    busy = false;
    onState('idle');
  }

  return {
    lang, bcp,
    get muted() { return muted; },
    get voiceName() { return chosen ? chosen.name : null; },
    supported: !!synth,
    say(text, tag) { if (!synth || muted || !text) return; queue.push({ text, tag }); pump(); },
    // cancel all speech now (a tap anywhere, mute, a replay)
    cancel() { gen++; queue = []; lastCancel = Date.now(); try { synth && synth.cancel(); } catch (e) { /* ignore */ } },
    setMuted(m) { muted = !!m; if (muted) this.cancel(); },
    // Chrome sometimes starts in a stuck state; a cancel inside the first user gesture clears it.
    unlock() { try { synth && synth.cancel(); } catch (e) { /* ignore */ } }
  };
}

export const sttSupported = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);

// listen() -> Promise<{text, confidence, alternatives} | {silence:true} | {error} | {aborted:true}>
export function createStt(lang) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const bcp = lang === 'en' ? 'en-US' : 'pt-BR';
  let rec = null, active = null;
  return {
    supported: !!SR,
    get listening() { return !!active; },
    abort() { if (active) active.finish({ aborted: true }); },
    stop() { try { rec && rec.stop(); } catch (e) { /* ignore */ } },
    listen(ms = 9000, onInterim) {
      if (active) active.finish({ aborted: true });
      return new Promise((resolve) => {
        if (!SR) return resolve({ error: 'unsupported' });
        const st = { done: false, last: '' };
        const timer = setTimeout(() => st.finish(st.last ? { text: st.last, confidence: null, alternatives: [], interimOnly: true } : { silence: true }), ms);
        st.finish = (r) => { if (st.done) return; st.done = true; clearTimeout(timer); if (active === st) active = null; try { rec && rec.abort(); } catch (e) { /* ignore */ } resolve(r); };
        active = st;
        let restarts = 0;
        const start = () => {
          if (st.done) return;
          try {
            rec = new SR();
            rec.lang = bcp; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 3;
          } catch (e) { return st.finish({ error: 'construct' }); }
          rec.onresult = (ev) => {
            const res = ev.results[ev.results.length - 1];
            if (!res.isFinal) { st.last = res[0].transcript.trim(); if (onInterim) onInterim(st.last); return; }
            const alts = Array.from(res).map((a) => ({ text: a.transcript.trim(), confidence: a.confidence }));
            st.finish({ text: alts[0].text, confidence: alts[0].confidence, alternatives: alts });
          };
          rec.onerror = (ev) => {
            if (ev.error === 'no-speech') return st.finish(st.last ? { text: st.last, interimOnly: true } : { silence: true });
            if (ev.error === 'aborted') return;
            return st.finish({ error: ev.error || 'error' });
          };
          rec.onend = () => { if (!st.done) { if (st.last) return st.finish({ text: st.last, interimOnly: true }); if (restarts++ < 3) setTimeout(start, 150); else st.finish({ silence: true }); } };
          try { rec.start(); } catch (e) { if (restarts++ < 3) setTimeout(start, 300); else st.finish({ error: 'start' }); }
        };
        start();
      });
    }
  };
}
