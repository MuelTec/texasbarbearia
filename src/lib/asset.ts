/**
 * URL de arquivo estático considerando o base do Vite.
 * Em github.io/texasbarbearia/ → '/texasbarbearia/logo.jpg'
 * No domínio próprio (base '/') → '/logo.jpg'
 */
export const asset = (p: string) =>
  import.meta.env.BASE_URL + p.replace(/^\/+/, '');
