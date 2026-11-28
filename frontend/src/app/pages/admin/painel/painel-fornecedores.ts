import { Component, inject, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { mensagemDeErro } from '../../../core/erro-api';
import { formatarTelefone, somenteDigitos } from '../../../core/mascaras';
import { Fornecedor, FornecedorCadastro } from '../../../core/models/loja';
import { AdminService } from '../../../core/services/admin.service';

function formatarCnpj(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function grupo(f?: Fornecedor) {
  return new FormGroup({
    razaoSocial: new FormControl(f?.razaoSocial ?? '', { nonNullable: true, validators: [Validators.required, Validators.maxLength(160)] }),
    cnpj: new FormControl(f ? formatarCnpj(f.cnpj) : '', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/)] }),
    telefone: new FormControl(f?.telefone ? formatarTelefone(f.telefone) : '', { nonNullable: true }),
    email: new FormControl(f?.email ?? '', { nonNullable: true, validators: [Validators.email, Validators.maxLength(160)] })
  });
}

@Component({
  selector: 'app-painel-fornecedores',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-fornecedores.html',
  styleUrl: './painel-fornecedores.css'
})
export class PainelFornecedores {
  private readonly admin = inject(AdminService);

  readonly aviso = output<string>();
  readonly fornecedores = signal<Fornecedor[]>([]);
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly salvando = signal(false);
  readonly editando = signal<number | null>(null);
  readonly confirmarRemocao = signal<number | null>(null);
  readonly formNovo = grupo();
  readonly formEdicao = grupo();

  constructor() {
    this.carregar();
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.admin
      .fornecedores()
      .pipe(finalize(() => this.carregando.set(false)))
      .subscribe({
        next: lista => this.fornecedores.set(this.ordenar(lista)),
        error: e => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os fornecedores.'))
      });
  }

  cnpj(valor: string): string {
    return formatarCnpj(valor);
  }

  mascarar(form: ReturnType<typeof grupo>, campo: 'cnpj' | 'telefone'): void {
    const controle = form.controls[campo];
    controle.setValue(campo === 'cnpj' ? formatarCnpj(controle.value) : formatarTelefone(controle.value), { emitEvent: false });
  }

  invalido(form: ReturnType<typeof grupo>, campo: 'razaoSocial' | 'cnpj' | 'email'): boolean {
    const c = form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  criar(): void {
    if (this.formNovo.invalid) {
      this.formNovo.markAllAsTouched();
      return;
    }
    if (this.salvando()) return;
    this.salvando.set(true);
    this.erro.set(null);
    this.admin
      .criarFornecedor(this.cadastro(this.formNovo))
      .pipe(finalize(() => this.salvando.set(false)))
      .subscribe({
        next: f => {
          this.fornecedores.update(lista => this.ordenar([...lista, f]));
          this.formNovo.reset();
          this.aviso.emit(`Fornecedor ${f.razaoSocial} cadastrado.`);
        },
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }

  editar(f: Fornecedor): void {
    this.editando.set(f.id);
    this.confirmarRemocao.set(null);
    this.formEdicao.reset();
    this.formEdicao.setValue(grupo(f).getRawValue());
  }

  salvar(f: Fornecedor): void {
    if (this.formEdicao.invalid) {
      this.formEdicao.markAllAsTouched();
      return;
    }
    if (this.salvando()) return;
    this.salvando.set(true);
    this.erro.set(null);
    this.admin
      .atualizarFornecedor(f.id, this.cadastro(this.formEdicao))
      .pipe(finalize(() => this.salvando.set(false)))
      .subscribe({
        next: atualizado => {
          this.fornecedores.update(lista => this.ordenar(lista.map(x => (x.id === atualizado.id ? atualizado : x))));
          this.editando.set(null);
          this.aviso.emit('Fornecedor atualizado.');
        },
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }

  remover(f: Fornecedor): void {
    if (this.confirmarRemocao() !== f.id) {
      this.confirmarRemocao.set(f.id);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.admin
      .removerFornecedor(f.id)
      .pipe(
        finalize(() => {
          this.salvando.set(false);
          this.confirmarRemocao.set(null);
        })
      )
      .subscribe({
        next: () => {
          this.fornecedores.update(lista => lista.filter(x => x.id !== f.id));
          this.aviso.emit(`Fornecedor ${f.razaoSocial} removido.`);
        },
        error: e =>
          this.erro.set(e?.status === 409 ? `${f.razaoSocial} tem produtos ligados. Troque o fornecedor desses produtos antes.` : mensagemDeErro(e))
      });
  }

  private cadastro(form: ReturnType<typeof grupo>): FornecedorCadastro {
    const v = form.getRawValue();
    return {
      razaoSocial: v.razaoSocial.trim(),
      cnpj: somenteDigitos(v.cnpj),
      telefone: somenteDigitos(v.telefone) || null,
      email: v.email.trim() || null
    };
  }

  private ordenar(lista: Fornecedor[]): Fornecedor[] {
    return [...lista].sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'));
  }
}
