import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// adapter-node: `npm run build` writes a Node server to build/, `npm start` runs it (PORT, HOST, ORIGIN).
export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
});
