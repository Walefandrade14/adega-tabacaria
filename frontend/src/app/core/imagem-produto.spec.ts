import { environment } from '../../environments/environment';
import { enderecoDaImagem, imagemDaCategoria, imagemDoProduto } from './imagem-produto';
import { Produto } from './models/produto';

function produto(parcial: Partial<Produto>): Produto {
  return {
    id: 1,
    nome: 'Gin',
    preco: 10,
    estoqueQuantidade: 1,
    categoria: { id: 1, nome: 'Bebidas' },
    restritoMaiorIdade: true,
    ofertaEspecial: false,
    ativo: true,
    ...parcial
  };
}

describe('imagem do produto', () => {
  it('foto enviada pelo painel aponta para o servidor da API', () => {
    const origem = environment.apiUrl.replace(/\/api\/?$/, '');
    expect(enderecoDaImagem('/api/imagens/produto-1-abc.png')).toBe(`${origem}/api/imagens/produto-1-abc.png`);
  });

  it('endereço externo ou local fica como está', () => {
    expect(enderecoDaImagem('https://cdn.exemplo.com/gin.jpg')).toBe('https://cdn.exemplo.com/gin.jpg');
    expect(enderecoDaImagem('img/cat-bebidas.jpg')).toBe('img/cat-bebidas.jpg');
  });

  it('sem foto usa a imagem da categoria', () => {
    expect(imagemDoProduto(produto({ imagemUrl: null }))).toBe('img/cat-bebidas.jpg');
    expect(imagemDoProduto(produto({ categoria: { id: 2, nome: 'Narguilé' } }))).toBe('img/cat-narguile.jpg');
    expect(imagemDaCategoria('Categoria nova')).toBe('img/cat-bebidas.jpg');
  });
});
