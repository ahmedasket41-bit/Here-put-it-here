// HUD: health, money, mission panel, speedometer, notifications, prompts.
// All values are pushed from real gameplay state — no fake statistics.

export class HUD {
  constructor() {
    this.el = {
      healthFill: document.getElementById('hud-health-fill'),
      money: document.getElementById('hud-money'),
      missionPanel: document.getElementById('hud-mission'),
      missionTitle: document.getElementById('hud-mission-title'),
      missionText: document.getElementById('hud-mission-text'),
      missionDist: document.getElementById('hud-mission-dist'),
      missionTimer: document.getElementById('hud-mission-timer'),
      speedBox: document.getElementById('hud-speed'),
      speedValue: document.getElementById('hud-speed-value'),
      prompt: document.getElementById('interact-prompt'),
      notifications: document.getElementById('notifications'),
      district: document.getElementById('hud-district'),
    };
    this._notifCount = 0;
  }

  setHealth(hp) {
    if (this.el.healthFill) this.el.healthFill.style.width = `${Math.max(0, Math.min(100, hp))}%`;
  }

  setMoney(v) {
    if (this.el.money) this.el.money.textContent = `$${Math.round(v).toLocaleString('en-US')}`;
  }

  setDistrict(name) {
    if (this.el.district) this.el.district.textContent = name;
  }

  showMission(title, text) {
    if (!this.el.missionPanel) return;
    this.el.missionPanel.classList.add('visible');
    if (this.el.missionTitle) this.el.missionTitle.textContent = title;
    if (this.el.missionText) this.el.missionText.textContent = text;
  }

  hideMission() {
    this.el.missionPanel?.classList.remove('visible');
  }

  setMissionDistance(d) {
    if (this.el.missionDist) {
      this.el.missionDist.textContent = d === null ? '' : `${Math.round(d)} م`;
    }
  }

  setMissionTimer(seconds) {
    if (this.el.missionTimer) {
      if (seconds === null) { this.el.missionTimer.textContent = ''; return; }
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      this.el.missionTimer.textContent = `${m}:${String(s).padStart(2, '0')}`;
      this.el.missionTimer.classList.toggle('urgent', seconds < 15);
    }
  }

  setDriving(driving, kmh = 0) {
    this.el.speedBox?.classList.toggle('visible', driving);
    if (this.el.speedValue) this.el.speedValue.textContent = String(kmh);
  }

  showPrompt(text) {
    if (!this.el.prompt) return;
    if (text) {
      this.el.prompt.textContent = text;
      this.el.prompt.classList.add('visible');
    } else {
      this.el.prompt.classList.remove('visible');
    }
  }

  notify(text, kind = 'info', duration = 3400) {
    if (!this.el.notifications) return;
    const el = document.createElement('div');
    el.className = `notification ${kind}`;
    el.textContent = text;
    el.dataset.seq = String(this._notifCount++);
    this.el.notifications.appendChild(el);
    while (this.el.notifications.children.length > 4) {
      this.el.notifications.removeChild(this.el.notifications.firstChild);
    }
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    }, duration);
  }

  setMinimapVisible(visible) {
    document.getElementById('minimap')?.classList.toggle('hidden', !visible);
  }
}
