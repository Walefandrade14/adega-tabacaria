import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { mensagemDeErro } from '../../../core/erro-api';
import { cpfValido, formatarCpf, somenteDigitos } from '../../../core/mascaras';
import { VendaBalcao } from '../../../core/models/loja';
import { Calculo } from '../../../core/models/pedido';
import { Produto } from '../../../core/models/produto';
import { AdminService } from '../../../core/services/admin.service';

interface Linha {
  produto: Produto;
  quantidade: number;
}

type Forma = VendaBalcao['formaPagamento'];

@Component({
  selector: 'app-painel-balcao',
  imports: [CurrencyPipe],
  templateUrl: './painel-balcao.html',
  styleUrl: './painel-balcao.css'
})
export class PainelBalcao {
  private readonly admin = inject(AdminService);
  private versao = 0;

  readonly aviso = output<string>();
  readonly produtos = signal<Produto[]>([]);
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly busca = signal('');
  readonly linhas = signal<Linha[]>([]);
  readonly cpf = signal('');
  readonly documentoConferido = signal(false);
  readonly forma = signal<Forma>('DINHEIRO');
  readonly calculo = signal<Calculo | null>(null);
  readonly calculando = signal(false);
  readonly vendendo = signal(false);

  readonly formas: [Forma, string][] = [
    ['DINHEIRO', 'Dinheiro'],
    ['CARTAO_DEBITO', 'Débito'],
    ['CARTAO_CREDITO', 'Crédito'],
    ['PIX', 'Pix']
  ];

  readonly encontrados = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const lista = this.produtos().filter(p => p.estoqueQuantidade > 0);
    return (termo ? lista.filter(p => p.nome.toLowerCase().includes(termo)) : lista).slice(0, 12);
  });

  readonly cpfInvalido = computed(() => {
    const d = somenteDigitos(this.cpf());
    return d.length > 0 && !cpfValido(d);
  });

  constructor() {
    this.admin
      .catalogo()
      .pipe(finalize(() => this.carregando.set(false)))
      .subscribe({
        next: lista => this.produtos.set([...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))),
        error: e => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os produtos.'))
      });
  }

  atualizarBusca(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  atualizarCpf(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    campo.value = formatarCpf(campo.value);
    this.cpf.set(campo.value);
    this.verificar();
  }

  adicionar(p: Produto): void {
    this.linhas.update(lista => {
      const existente = lista.find(l => l.produto.id === p.id);
      return existente
        ? lista.map(l => (l.produto.id === p.id ? { ...l, quantidade: l.quantidade + 1 } : l))
        : [...lista, { produto: p, quantidade: 1 }];
    });
    this.verificar();
  }

  mudarQuantidade(l: Linha, delta: number): void {
    const nova = l.quantidade + delta;
    this.linhas.update(lista =>
      nova <= 0 ? lista.filter(x => x.produto.id !== l.produto.id) : lista.map(x => (x.produto.id === l.produto.id ? { ...x, quantidade: nova } : x))
    );
    this.verificar();
  }

  marcarDocumento(evento: Event): void {
    this.documentoConferido.set((evento.target as HTMLInputElement).checked);
    this.verificar();
  }

  escolherForma(evento: Event): void {
    this.forma.set((evento.target as HTMLSelectElement).value as Forma);
  }

  limpar(): void {
    this.linhas.set([]);
    this.cpf.set('');
    this.documentoConferido.set(false);
    this.forma.set('DINHEIRO');
    this.calculo.set(null);
    this.erro.set(null);
  }

  vender(): void {
    const c = this.calculo();
    if (!c?.podeFinalizar || this.vendendo() || this.cpfInvalido()) return;
    this.vendendo.set(true);
    this.erro.set(null);
    this.admin
      .venderNoBalcao({ ...this.requisicao(), formaPagamento: this.forma() })
      .pipe(finalize(() => this.vendendo.set(false)))
      .subscribe({
        next: pedido => {
          this.aviso.emit(pedido.status === 'CONCLUIDO' ? `Venda #${pedido.id} concluída.` : `Venda #${pedido.id} registrada: confirme o Pix na aba Pedidos.`);
          this.limpar();
          this.admin.catalogo().subscribe({ next: lista => this.produtos.set([...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))), error: () => {} });
        },
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }

  private verificar(): void {
    const versao = ++this.versao;
    if (!this.linhas().length || this.cpfInvalido()) {
      this.calculo.set(null);
      return;
    }
    this.calculando.set(true);
    this.admin
      .verificarBalcao(this.requisicao())
      .pipe(finalize(() => versao === this.versao && this.calculando.set(false)))
      .subscribe({
        next: c => {
          if (versao !== this.versao) return;
          this.calculo.set(c);
          this.erro.set(null);
        },
        error: e => versao === this.versao && this.erro.set(mensagemDeErro(e))
      });
  }

  private requisicao(): Omit<VendaBalcao, 'formaPagamento'> {
    return {
      clienteCpf: somenteDigitos(this.cpf()) || null,
      itens: this.linhas().map(l => ({ produtoId: l.produto.id, quantidade: l.quantidade })),
      documentoConferido: this.documentoConferido()
    };
  }
}
