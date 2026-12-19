// Publicado em github.io/texasbarbearia/ (repo próprio MuelTec/texasbarbearia),
// então os assets precisam do prefixo da subpasta.
// Quando texasbarbearia.com apontar pra raiz do repo, troque pra '/'.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/texasbarbearia/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Firebase em chunk separado: muda pouco, fica em cache
        codeSplitting: {
          groups: [
            { name: 'firebase', test: /node_modules[/\\](@firebase|firebase)\b/ },
            { name: 'react', test: /node_modules[/\\](react|react-dom|react-router)/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
});
