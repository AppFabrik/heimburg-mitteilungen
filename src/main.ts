import './style.css'
import { isSupabaseConfigured, supabase } from './lib/supabase'

const root = document.querySelector<HTMLDivElement>('#app')!

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!)
}

function renderSetup() {
  root.innerHTML = `
    <main class="shell">
      <header class="topbar"><div class="brand-mark">H</div><div><strong>Heimburg</strong><span>Mitteilungen</span></div></header>
      <section class="welcome">
        <p class="eyebrow">GUT INFORMIERT IN HEIMBURG</p>
        <h1>Was gibt es Neues?</h1>
        <p class="lead">Hier erscheinen künftig aktuelle Meldungen und wichtige Hinweise aus unserem Ort.</p>
        <div class="setup-note"><strong>Die Einrichtung läuft.</strong><p>Die Verbindung zu Supabase wird vorbereitet. Sobald die geschützten Zugangsdaten hinterlegt sind, können die Inhalte geladen werden.</p></div>
      </section>
      <section class="columns">
        <article class="panel"><div class="panel-icon">✦</div><h2>Aktuelle Meldungen</h2><p>Neuigkeiten, Informationen und Berichte aus Heimburg.</p><p class="empty">Aktuell sind noch keine Meldungen veröffentlicht.</p></article>
        <article class="panel"><div class="panel-icon">!</div><h2>Wichtige Hinweise</h2><p>Dringende Informationen mit besonderer Priorität und zeitlicher Gültigkeit.</p><p class="empty">Aktuell liegen keine wichtigen Hinweise vor.</p></article>
      </section>
      <footer>Heimburg Mitteilungen · Ein Angebot für Heimburg</footer>
    </main>`
}

async function renderAdmin() {
  if (!supabase) return renderSetup()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) {
    root.innerHTML = `
      <main class="auth-shell">
        <a class="back-link" href="./">← Zur öffentlichen Übersicht</a>
        <section class="auth-card">
          <div class="brand-mark large">H</div><p class="eyebrow">GESCHÜTZTER BEREICH</p>
          <h1>Administration</h1><p class="lead">Bitte melde dich mit deinem freigeschalteten Administrationskonto an.</p>
          <form id="login-form">
            <label for="email">E-Mail-Adresse</label><input id="email" name="email" type="email" autocomplete="username" required />
            <label for="password">Passwort</label><input id="password" name="password" type="password" autocomplete="current-password" required />
            <button type="submit">Anmelden</button><p class="form-message" id="message" role="status"></p>
          </form>
        </section>
      </main>`
    root.querySelector<HTMLFormElement>('#login-form')!.addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = event.currentTarget as HTMLFormElement
      const data = new FormData(form)
      const message = root.querySelector<HTMLElement>('#message')!
      const { error } = await supabase!.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      })
      if (error) message.textContent = 'Anmeldung nicht möglich. Bitte Zugangsdaten prüfen.'
      else await renderAdmin()
    })
    return
  }

  root.innerHTML = `
    <main class="auth-shell"><section class="auth-card wide">
      <p class="eyebrow">HEIMBURG MITTEILUNGEN</p><h1>Administrationsbereich</h1>
      <p class="lead">Du bist angemeldet als <strong>${escapeHtml(session.user.email ?? '')}</strong>.</p>
      <div class="setup-note"><strong>Der geschützte Zugang ist vorbereitet.</strong><p>Als Nächstes werden die Admin-Berechtigung in der Datenbank und die Verwaltungsfunktionen eingerichtet. Eine Anmeldung allein verleiht noch keine Schreibrechte.</p></div>
      <button id="logout" class="secondary">Abmelden</button>
    </section></main>`
  root.querySelector<HTMLButtonElement>('#logout')!.addEventListener('click', async () => {
    await supabase!.auth.signOut()
    await renderAdmin()
  })
}

if (location.pathname.endsWith('/admin') || location.pathname.endsWith('/admin/')) {
  if (!isSupabaseConfigured) renderSetup()
  else void renderAdmin()
} else {
  renderSetup()
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/heimburg-mitteilungen/sw.js')
  })
}
