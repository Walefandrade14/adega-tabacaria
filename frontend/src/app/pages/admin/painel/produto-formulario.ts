import { Component, DestroyRef, ElementRef, OnInit, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, catchError, finalize, of, switchMap } from 'rxjs';
import { mensagemDeErro } from '../../../core/erro-api';
import { enderecoDaImagem, imagemDaCategoria } from '../../../core/imagem-produto';
import { Categoria } from '../../../core/models/categoria';
import { Fornecedor } from '../../../core/models/loja';
import { Produto, ProdutoCadastro } from '../../../core/models/produto';
import { AdminService } from '../../../core/services/admin.service';

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const LIMITE_FOTO = 2 * 1024 * 1024;

type Campo = 'nome' | 'categoriaId' | 'preco' | 'estoqueQuantidade' | 'limiteDiarioOferta' | 'imagemUrl';

@Component({
  selector: 'app-produto-formulario',
  imports: [ReactiveFormsModule],
  templateUrl: './produto-formulario.html',
  styleUrl: './produto-formulario.css',
  host: { '(document:keydown.escape)': 'sair()' }
})
export class ProdutoFormulario implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly produto = input<Produto | null>(null);
  readonly categorias = input.required<Categoria[]>();
  readonly salvo = output<Produto>();
  readonly fechar = output<void>();

  private readonly primeiro = viewChild<ElementRef<HTMLInputElement>>('primeiro');

  readonly salvando = signal(false);
  readonly tentou = signal(false);
  readonly erro = signal<string | null>(null);
  readonly fornecedores = signal<Fornecedor[]>([]);
  readonly foto = signal<File | null>(null);
  readonly previaLocal = signal<string | null>(null);
  readonly erroFoto = signal<string | null>(null);
  private readonly criado = signal<Produto | null>(null);

  readonly form = this.fb.group({
    nome: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(160)]),
    categoriaId: this.fb.control<number | null>(null, Validators.required),
    fornecedorId: this.fb.control<number | null>(null),
    preco: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    estoqueQuantidade: this.fb.control<number | null>(0, [Validators.required, Validators.min(0)]),
    descricao: this.fb.nonNullable.control(''),
    imagemUrl: this.fb.nonNullable.control('', [Validators.maxLength(255), Validators.pattern(/^(https?:\/\/\S+|img\/\S+|\/api\/imagens\/\S+)?$/)]),
    restritoMaiorIdade: this.fb.nonNullable.control(false),
    ofertaEspecial: this.fb.nonNullable.control(false),
    limiteDiarioOferta: this.fb.control<number | null>(null, Validators.min(1)),
    ativo: this.fb.nonNullable.control(true)
  });

  constructor() {
    afterNextRender(() => this.primeiro()?.nativeElement.focus());
    this.admin.fornecedores().subscribe({ next: lista => this.fornecedores.set(lista), error: () => {} });
    this.destroyRef.onDestroy(() => this.liberarPrevia());
  }

  ngOnInit(): void {
    const p = this.produto();
    if (p) {
      this.form.setValue({
        nome: p.nome,
        categoriaId: p.categoria.id,
        fornecedorId: p.fornecedorId ?? null,
        preco: p.preco,
        estoqueQuantidade: p.estoqueQuantidade,
        descricao: p.descricao ?? '',
        imagemUrl: p.imagemUrl ?? '',
        restritoMaiorIdade: p.restritoMaiorIdade,
        ofertaEspecial: p.ofertaEspecial,
        limiteDiarioOferta: p.limiteDiarioOferta ?? null,
        ativo: p.ativo
      });
    } else if (this.categorias().length) {
      this.form.controls.categoriaId.setValue(this.categorias()[0].id);
    }
  }

  previa(): string {
    const local = this.previaLocal();
    if (local) return local;
    const url = this.form.controls.imagemUrl.value.trim();
    if (url && this.form.controls.imagemUrl.valid) return enderecoDaImagem(url);
    const categoria = this.categorias().find(c => c.id === this.form.controls.categoriaId.value);
    return imagemDaCategoria(categoria?.nome ?? '');
  }

  escolherFoto(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    if (!arquivo) return;
    if (!TIPOS_FOTO.includes(arquivo.type)) {
      this.erroFoto.set('Use uma foto JPG, PNG ou WebP.');
      return;
    }
    if (arquivo.size > LIMITE_FOTO) {
      this.erroFoto.set('A foto passa de 2 MB. Diminua e tente de novo.');
      return;
    }
    this.erroFoto.set(null);
    this.liberarPrevia();
    this.foto.set(arquivo);
    this.previaLocal.set(URL.createObjectURL(arquivo));
  }

  tirarFoto(): void {
    this.liberarPrevia();
    this.foto.set(null);
    this.erroFoto.set(null);
  }

  sair(): void {
    const criado = this.criado();
    if (criado) this.salvo.emit(criado);
    else this.fechar.emit();
  }

  invalido(campo: Campo): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.tentou());
  }

  salvar(): void {
    this.tentou.set(true);
    if (this.form.invalid || this.salvando()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const dados: ProdutoCadastro = {
      nome: v.nome.trim(),
      descricao: v.descricao.trim() || null,
      preco: Number(v.preco),
      estoqueQuantidade: Number(v.estoqueQuantidade),
      categoriaId: Number(v.categoriaId),
      fornecedorId: v.fornecedorId ? Number(v.fornecedorId) : null,
      restritoMaiorIdade: v.restritoMaiorIdade,
      ofertaEspecial: v.ofertaEspecial,
      limiteDiarioOferta: v.ofertaEspecial && v.limiteDiarioOferta ? Number(v.limiteDiarioOferta) : null,
      ativo: v.ativo,
      imagemUrl: v.imagemUrl.trim() || null
    };
    const atual = this.produto() ?? this.criado();
    const pedido = atual ? this.admin.atualizarProduto(atual.id, dados) : this.admin.criarProduto(dados);
    this.salvando.set(true);
    this.erro.set(null);
    pedido
      .pipe(
        switchMap(p => {
          this.criado.set(p);
          const foto = this.foto();
          if (!foto) return of(p);
          return this.admin.enviarImagem(p.id, foto).pipe(
            catchError(e => {
              this.erro.set(`O produto foi salvo, mas a foto não subiu: ${mensagemDeErro(e)}`);
              return EMPTY;
            })
          );
        }),
        finalize(() => this.salvando.set(false))
      )
      .subscribe({
        next: p => this.salvo.emit(p),
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }

  private liberarPrevia(): void {
    const atual = this.previaLocal();
    if (atual) URL.revokeObjectURL(atual);
    this.previaLocal.set(null);
  }
}
