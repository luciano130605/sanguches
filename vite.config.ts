import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { apiDevServer, demoServer } from './demo-server.ts'

// Dominios de túneles (VS Code dev tunnels, ngrok, cloudflared) para probar desde el celular.
const TUNNELS = ['.devtunnels.ms', '.ngrok-free.app', '.ngrok.app', '.trycloudflare.com', '.loca.lt']

export default defineConfig(({ mode }) => {
  // Las variables del servidor (MONGODB_URI, SESSION_SECRET) del .env, para la API local.
  const env = loadEnv(mode, process.cwd(), '')
  for (const k of ['MONGODB_URI', 'MONGODB_DB', 'SESSION_SECRET', 'ALLOW_SIGNUP', 'ABLY_API_KEY', 'MP_ACCESS_TOKEN', 'RESEND_API_KEY', 'EMAIL_FROM']) {
    if (env[k] && !process.env[k]) process.env[k] = env[k]
  }

  return {
    plugins: [react(), tailwindcss(), demoServer(), apiDevServer()],
    // host: true → se puede abrir desde el celular con la IP de la compu (misma WiFi).
    server: { host: true, allowedHosts: TUNNELS },
    preview: { host: true, allowedHosts: TUNNELS },
  }
})
