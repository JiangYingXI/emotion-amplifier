/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE: string;
  readonly VITE_CLOUD_ENDPOINT: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
