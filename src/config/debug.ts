// Atajos de depuración. Solo existen con `npm run dev`: en `npm run build` import.meta.env.DEV es false
// y Vite elimina el código que depende de ellos
export const DEBUG_ENABLED = import.meta.env.DEV;

// Tecla que desbloquea todas las habilidades de Jake al momento (solo con DEBUG_ENABLED)
export const DEBUG_UNLOCK_ABILITIES_KEY = 'U';
