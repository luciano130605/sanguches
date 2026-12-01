/**
 * Envío de emails con Resend (https://resend.com).
 *
 * - RESEND_API_KEY: la API key de Resend. Sin ella no se manda nada (en desarrollo se
 *   muestra el email en la consola, así se puede probar el link).
 * - EMAIL_FROM: remitente, por defecto "Sanguchería QR <hola@sangucheria.qr.lucianodelapena.com>". El dominio
 *   tiene que estar verificado en Resend. Sin dominio verificado, Resend solo deja
 *   mandar desde onboarding@resend.dev y únicamente al email de la cuenta de Resend.
 */

const ACCENT = '#e2562b'

export const emailEnabled = () => !!process.env.RESEND_API_KEY?.trim()

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Arma un email simple: título, párrafos, un botón y una nota chica al pie. */
function layout(o: { title: string; paragraphs: string[]; button?: { label: string; url: string }; footnote?: string }) {
  const p = o.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#3d3a36">${esc(t)}</p>`).join('')
  const btn = o.button
    ? `<p style="margin:22px 0 8px"><a href="${esc(o.button.url)}" style="display:inline-block;background:${ACCENT};color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 22px;border-radius:12px">${esc(o.button.label)}</a></p>
       <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#8a847c">Si el botón no anda, copiá este link:<br><a href="${esc(o.button.url)}" style="color:#8a847c;word-break:break-all">${esc(o.button.url)}</a></p>`
    : ''
  const foot = o.footnote ? `<p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#8a847c">${esc(o.footnote)}</p>` : ''
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f6f2eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2eb;padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdf9;border:1px solid #e8e1d6;border-radius:20px;padding:32px">
<tr><td>
<p style="margin:0 0 22px;font-size:13px;font-weight:700;letter-spacing:.04em;color:${ACCENT}">SANGUCHERÍA QR</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#1f1c19">${esc(o.title)}</h1>
${p}${btn}${foot}
</td></tr></table>
</td></tr></table></body></html>`
}

export type Email = { to: string; subject: string; html: string; text: string }

export async function sendEmail(mail: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) {
    console.log(`[email sin enviar: falta RESEND_API_KEY] Para: ${mail.to} · ${mail.subject}\n${mail.text}`)
    return false
  }
  const from = process.env.EMAIL_FROM?.trim() || 'Sanguchería QR <hola@sangucheria.qr.lucianodelapena.com>'
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!r.ok) {
      console.error('Resend respondió', r.status, await r.text().catch(() => ''))
      return false
    }
    return true
  } catch (e) {
    console.error('No se pudo mandar el email', e)
    return false
  }
}

// ---------- Plantillas ----------

export function verifyEmail(to: string, url: string): Email {
  return {
    to,
    subject: 'Confirmá tu email · Sanguchería QR',
    html: layout({
      title: 'Confirmá tu email',
      paragraphs: ['Gracias por crear tu cuenta en Sanguchería QR.', 'Tocá el botón para confirmar que este email es tuyo.'],
      button: { label: 'Confirmar email', url },
      footnote: 'El link vence en 48 horas. Si no creaste esta cuenta, ignorá este email.',
    }),
    text: `Confirmá tu email de Sanguchería QR entrando a este link (vence en 48 horas):\n${url}\n\nSi no creaste esta cuenta, ignorá este email.`,
  }
}

export function resetEmail(to: string, url: string): Email {
  return {
    to,
    subject: 'Cambiá tu contraseña · Sanguchería QR',
    html: layout({
      title: 'Elegí una contraseña nueva',
      paragraphs: ['Pediste cambiar la contraseña de tu cuenta de Sanguchería QR.', 'Tocá el botón para elegir una nueva.'],
      button: { label: 'Cambiar contraseña', url },
      footnote: 'El link vence en 1 hora y sirve una sola vez. Si no lo pediste vos, ignorá este email: tu contraseña sigue igual.',
    }),
    text: `Para elegir una contraseña nueva en Sanguchería QR entrá a este link (vence en 1 hora):\n${url}\n\nSi no lo pediste vos, ignorá este email.`,
  }
}

export function welcomeEmail(to: string, o: { panelUrl: string; shopName?: string; menuUrl?: string }): Email {
  const intro = o.shopName ? `Tu cuenta quedó confirmada y ${o.shopName} ya está listo para recibir pedidos.` : 'Tu cuenta quedó confirmada.'
  const steps = [
    '1. Cargá tus ingredientes, precios y combos en el panel.',
    '2. Imprimí los QR desde "QR y llamador" y ponelos en el mostrador y las mesas.',
    '3. Abrí la Caja y la Cocina en las pantallas del local, y el Llamador en la tele.',
  ]
  return {
    to,
    subject: '¡Bienvenido a Sanguchería QR!',
    html: layout({
      title: '¡Bienvenido!',
      paragraphs: [intro, 'Para arrancar:', ...steps, ...(o.menuUrl ? [`Tu menú para los clientes: ${o.menuUrl}`] : [])],
      button: { label: 'Ir a mi panel', url: o.panelUrl },
      footnote: 'Cualquier duda, respondé este email.',
    }),
    text: `${intro}\n\nPara arrancar:\n${steps.join('\n')}\n${o.menuUrl ? `\nTu menú: ${o.menuUrl}\n` : ''}\nTu panel: ${o.panelUrl}`,
  }
}
