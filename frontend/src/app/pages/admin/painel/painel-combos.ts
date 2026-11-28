import { Component, inject, output, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, finalize, forkJoin } from 'rxjs';
import { mensagemDeErro } from '../../../core/erro-api';
import { Combo, ComboCadastro } from '../../../core/models/loja';
import { Produto } from '../../../core/models/produto';
import { AdminService } from '../../../core/services/admin.service';

type Tipo = 'percentual' | 'fixo';

function linhaItem(produtoId: number | null = null, quantidade = 1) {
  return new FormGroup({
    produtoId: new FormControl<number | null>(produtoId, { validators: [Validators.required] }),
    quantidade: new FormControl(quantidade, { nonNullable: true, validators: [Validators.required, Validators.min(1)] })
  });
}

@Component({
  selector: 'app-painel-combos',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-combos.html',
  styleUrl: './painel-combos.css'
})
export class PainelCombos {
  private readonly admin = inject(AdminService);

  readonly aviso = output<string>();
  readonly combos = signal<Combo[]>([]);
  readonly produtos = signal<Produto[]>([]);
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly salvando = signal(false);
  readonly editando = signal<Combo | 'novo' | null>(null);
  readonly ocupado = signal<number | null>(null);

  readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    tipo: new FormControl<Tipo>('percentual', { nonNullable: true }),
    valor: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0.01)] }),
    ativo: new FormControl(true, { nonNullable: true }),
    itens: new FormArray([linhaItem(), linhaItem()])
  });

  constructor() {
    this.carregar();
  }

  get itens(): FormArray<ReturnType<typeof linhaItem>> {
    return this.form.controls.itens;
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    forkJoin({ combos: this.admin.combos(), produtos: this.admin.produtos() })
      .pipe(finalize(() => this.carregando.set(false)))
      .subscribe({
        next: ({ combos, produtos }) => {
          this.combos.set(this.ordenar(combos));
          this.produtos.set(produtos.filter(p => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')));
        },
        error: e => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os combos.'))
      });
  }

  descricaoDesconto(c: Combo): string {
    if (c.descontoPercentual) return `${Number(c.descontoPercentual).toLocaleString('pt-BR')}% de desconto`;
    if (c.descontoValorFixo) return `${Number(c.descontoValorFixo).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} de desconto`;
    return 'Sem desconto';
  }

  resumoItens(c: Combo): string {
    return c.itens.map(i => `${i.quantidade}× ${i.produtoNome}`).join(' + ');
  }

  novo(): void {
    this.form.reset({ nome: '', tipo: 'percentual', valor: null, ativo: true });
    this.itens.clear();
    this.itens.push(linhaItem());
    this.itens.push(linhaItem());
    this.editando.set('novo');
  }

  editar(c: Combo): void {
    this.form.reset({
      nome: c.nome,
      tipo: c.descontoPercentual ? 'percentual' : 'fixo',
      valor: Number(c.descontoPercentual ?? c.descontoValorFixo ?? 0) || null,
      ativo: c.ativo
    });
    this.itens.clear();
    c.itens.forEach(i => this.itens.push(linhaItem(i.produtoId, i.quantidade)));
    this.editando.set(c);
  }

  adicionarItem(): void {
    this.itens.push(linhaItem());
  }

  removerItem(i: number): void {
    if (this.itens.length > 1) this.itens.removeAt(i);
  }

  invalido(campo: 'nome' | 'valor'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erro.set('Preencha o nome, o desconto e escolha os produtos do combo.');
      return;
    }
    if (this.salvando()) return;
    const v = this.form.getRawValue();
    const porProduto = new Map<number, number>();
    v.itens.forEach(i => porProduto.set(Number(i.produtoId), (porProduto.get(Number(i.produtoId)) ?? 0) + Number(i.quantidade)));
    const dados: ComboCadastro = {
      nome: v.nome.trim(),
      descontoPercentual: v.tipo === 'percentual' ? Number(v.valor) : null,
      descontoValorFixo: v.tipo === 'fixo' ? Number(v.valor) : null,
      ativo: v.ativo,
      itens: [...porProduto].map(([produtoId, quantidade]) => ({ produtoId, quantidade }))
    };
    const alvo = this.editando();
    const chamada = alvo && alvo !== 'novo' ? this.admin.atualizarCombo(alvo.id, dados) : this.admin.criarCombo(dados);
    this.salvando.set(true);
    this.erro.set(null);
    chamada.pipe(finalize(() => this.salvando.set(false))).subscribe({
      next: c => {
        this.combos.update(lista => this.ordenar([...lista.filter(x => x.id !== c.id), c]));
        this.editando.set(null);
        this.aviso.emit(alvo === 'novo' ? `Combo "${c.nome}" criado.` : `Combo "${c.nome}" atualizado.`);
      },
      error: e => this.erro.set(mensagemDeErro(e))
    });
  }

  alternarAtivo(c: Combo): void {
    if (this.ocupado()) return;
    this.ocupado.set(c.id);
    this.erro.set(null);
    const chamada: Observable<unknown> = c.ativo
      ? this.admin.desativarCombo(c.id)
      : this.admin.atualizarCombo(c.id, {
          nome: c.nome,
          descontoPercentual: c.descontoPercentual,
          descontoValorFixo: c.descontoValorFixo,
          ativo: true,
          itens: c.itens.map(i => ({ produtoId: i.produtoId, quantidade: i.quantidade }))
        });
    chamada.pipe(finalize(() => this.ocupado.set(null))).subscribe({
      next: () => {
        this.combos.update(lista => lista.map(x => (x.id === c.id ? { ...x, ativo: !c.ativo } : x)));
        this.aviso.emit(c.ativo ? `Combo "${c.nome}" desativado.` : `Combo "${c.nome}" ativado.`);
      },
      error: e => this.erro.set(mensagemDeErro(e))
    });
  }

  private ordenar(lista: Combo[]): Combo[] {
    return [...lista].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
}
