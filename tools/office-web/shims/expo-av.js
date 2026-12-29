import React from 'react';
import { memUrl } from './expo-file-system';
export const ResizeMode = { CONTAIN: 'contain', COVER: 'cover', STRETCH: 'fill' };
export function Video({ source, style, useNativeControls, shouldPlay, isMuted, resizeMode, onError }) {
  const s = Array.isArray(style) ? Object.assign({}, ...style) : style || {};
  return <video src={memUrl(source && source.uri)} controls={!!useNativeControls} autoPlay={!!shouldPlay} muted={!!isMuted} preload="metadata" playsInline onError={onError} style={{ ...s, objectFit: resizeMode || 'contain', pointerEvents: useNativeControls ? 'auto' : 'none' }} />;
}
class Sound {
  static async createAsync(src, st, cb) { const x = new Sound(); x.cb = cb || null; await x._load(src.uri, st); return { sound: x, status: x._st() }; }
  async _load(uri, st) {
    const a = (this.a = new window.Audio(memUrl(uri))); a.preload = 'auto';
    const say = () => this.cb && this.cb(this._st());
    ['timeupdate', 'play', 'pause', 'loadedmetadata', 'durationchange'].forEach((e) => a.addEventListener(e, say));
    a.addEventListener('ended', () => this.cb && this.cb({ ...this._st(), didJustFinish: true, isPlaying: false }));
    if (st && st.shouldPlay) await a.play();
  }
  _st() { const a = this.a; return a ? { isLoaded: true, isPlaying: !a.paused, positionMillis: a.currentTime * 1000, durationMillis: isFinite(a.duration) ? a.duration * 1000 : undefined, didJustFinish: false } : { isLoaded: false }; }
  setOnPlaybackStatusUpdate(f) { this.cb = f; }
  async getStatusAsync() { return this._st(); }
  async playAsync() { if (this.a) await this.a.play(); }
  async pauseAsync() { if (this.a) this.a.pause(); }
  async stopAsync() { if (this.a) { this.a.pause(); this.a.currentTime = 0; } }
  async setPositionAsync(ms) { if (this.a) this.a.currentTime = ms / 1000; }
  async unloadAsync() { const a = this.a; this.cb = null; this.a = null; if (a) { a.pause(); a.removeAttribute('src'); a.load(); } }
}
// MP4 умеет не каждый браузер; тогда пишется WebM — телефоны его проигрывают
const mime = () => ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
class Recording {
  async prepareToRecordAsync() { this.s = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = mime(); this.r = new MediaRecorder(this.s, { ...(m ? { mimeType: m } : null), audioBitsPerSecond: 48000 }); this.c = []; this.r.ondataavailable = (e) => { if (e.data && e.data.size) this.c.push(e.data); }; }
  setProgressUpdateInterval(ms) { this.iv = ms; }
  setOnRecordingStatusUpdate(f) { this.cb = f; }
  async startAsync() { this.r.start(1000); this.t0 = Date.now(); this.on = true; this.t = setInterval(() => this.cb && this.cb(this._st()), this.iv || 500); }
  _st() { return { isRecording: !!this.on, durationMillis: this.t0 ? (this.t1 || Date.now()) - this.t0 : 0 }; }
  async getStatusAsync() { return this._st(); }
  async stopAndUnloadAsync() {
    if (!this.on) return; this.on = false; this.t1 = Date.now(); clearInterval(this.t);
    await new Promise((ok) => { this.r.onstop = ok; this.r.stop(); }); this.s.getTracks().forEach((t) => t.stop());
    this.u = URL.createObjectURL(new Blob(this.c, { type: this.r.mimeType || 'audio/webm' }));
  }
  getURI() { return this.u || null; }
}
export const Audio = {
  Sound, Recording, setAudioModeAsync: async () => {}, RecordingOptionsPresets: { HIGH_QUALITY: {} },
  requestPermissionsAsync: async () => { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); return { granted: true, status: 'granted' }; } catch (e) { return { granted: false, status: 'denied' }; } },
  AndroidOutputFormat: {}, AndroidAudioEncoder: {}, IOSOutputFormat: {}, IOSAudioQuality: {},
};
