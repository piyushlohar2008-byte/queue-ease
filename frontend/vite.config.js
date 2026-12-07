
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  if (mode === 'android' || mode === 'ios') {
    const { VITE_API_BASE_URL: apiBaseUrl } = loadEnv(mode, '.', '')
    let apiUrl

    try {
      apiUrl = new URL(apiBaseUrl)
    } catch {
      throw new Error(`Set VITE_API_BASE_URL in .env.${mode} to the reachable HTTPS API URL before building the mobile app.`)
    }

    if (apiUrl.protocol !== 'https:' || apiUrl.hostname === 'localhost') {
      throw new Error(`Mobile builds require VITE_API_BASE_URL in .env.${mode} to use a reachable HTTPS API host.`)
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
  }
})
