import { environment } from '../../environments/environment';
import { CATEGORIAS_VITRINE, slugCategoria } from './models/categoria';
import { Produto } from './models/produto';

const ORIGEM_API = environment.apiUrl.replace(/\/api\/?$/, '');

export function enderecoDaImagem(url: string): string {
  return url.startsWith('/api/') ? ORIGEM_API + url : url;
}

export function imagemDoProduto(produto: Produto): string {
  if (produto.imagemUrl) return enderecoDaImagem(produto.imagemUrl);
  return imagemDaCategoria(produto.categoria?.nome ?? '');
}

export function imagemDaCategoria(nome: string): string {
  const slug = slugCategoria(nome);
  return CATEGORIAS_VITRINE.find(c => c.slug === slug)?.imagem ?? 'img/cat-bebidas.jpg';
}
