import { TestBed } from '@angular/core/testing';
import { Produto } from '../models/produto';
import { CarrinhoService } from './carrinho.service';

const CHAVE = 'loudfeliz.carrinho';

function produto(id: number, preco: number, estoque: number): Produto {
  return {
    id,
    nome: `Produto ${id}`,
    preco,
    estoqueQuantidade: estoque,
    categoria: { id: 1, nome: 'Bebidas' },
    restritoMaiorIdade: false,
    ofertaEspecial: false,
    ativo: true
  };
}

describe('CarrinhoService', () => {
  beforeEach(() => {
    localStorage.removeItem(CHAVE);
    TestBed.configureTestingModule({});
  });

  afterEach(() => localStorage.removeItem(CHAVE));

  it('soma itens iguais e respeita o estoque', () => {
    const carrinho = TestBed.inject(CarrinhoService);
    const gin = produto(1, 100, 3);
    carrinho.adicionar(gin);
    carrinho.adicionar(gin, 5);
    expect(carrinho.quantidadeDe(1)).toBe(3);
    carrinho.adicionar(produto(2, 5.5, 10), 2);
    expect(carrinho.quantidadeTotal()).toBe(5);
    expect(carrinho.valorProdutos()).toBeCloseTo(311, 2);
    expect(carrinho.paraRequisicao()).toEqual([
      { produtoId: 1, quantidade: 3 },
      { produtoId: 2, quantidade: 2 }
    ]);
  });

  it('não adiciona produto esgotado', () => {
    const carrinho = TestBed.inject(CarrinhoService);
    carrinho.adicionar(produto(1, 10, 0));
    expect(carrinho.itens()).toEqual([]);
  });

  it('alterar para zero remove e alterar acima do estoque limita', () => {
    const carrinho = TestBed.inject(CarrinhoService);
    carrinho.adicionar(produto(1, 10, 4));
    carrinho.alterar(1, 50);
    expect(carrinho.quantidadeDe(1)).toBe(4);
    carrinho.alterar(1, 0);
    expect(carrinho.itens().length).toBe(0);
  });

  it('guarda no navegador e lê de volta', () => {
    const carrinho = TestBed.inject(CarrinhoService);
    carrinho.adicionar(produto(7, 20, 9), 2);
    TestBed.flushEffects();
    expect(JSON.parse(localStorage.getItem(CHAVE) ?? '[]')[0].quantidade).toBe(2);
    const outro = TestBed.runInInjectionContext(() => new CarrinhoService());
    expect(outro.quantidadeDe(7)).toBe(2);
  });

  it('ignora carrinho salvo corrompido', () => {
    localStorage.setItem(CHAVE, '{quebrado');
    expect(TestBed.inject(CarrinhoService).itens()).toEqual([]);
  });
});
