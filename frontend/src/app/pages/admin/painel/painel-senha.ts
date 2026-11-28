import { Component, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { mensagemDeErro } from '../../../core/erro-api';

function senhasIguais(grupo: AbstractControl): ValidationErrors | null {
  const nova = grupo.get('novaSenha')?.value;
  const confirmacao = grupo.get('confirmacao')?.value;
  return nova && confirmacao && nova !== confirmacao ? { senhasDiferentes: true } : null;
}

@Component({
  selector: 'app-painel-senha',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-senha.html',
  styleUrl: './painel-senha.css',
  host: { '(document:keydown.escape)': 'fechar.emit()' }
})
export class PainelSenha {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly primeiro = viewChild<ElementRef<HTMLInputElement>>('primeiro');

  readonly fechar = output<void>();
  readonly trocada = output<void>();
  readonly salvando = signal(false);
  readonly tentou = signal(false);
  readonly erro = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      senhaAtual: ['', Validators.required],
      novaSenha: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(72)]],
      confirmacao: ['', Validators.required]
    },
    { validators: senhasIguais }
  );

  constructor() {
    afterNextRender(() => this.primeiro()?.nativeElement.focus());
  }

  invalido(campo: 'senhaAtual' | 'novaSenha' | 'confirmacao'): boolean {
    const c = this.form.controls[campo];
    const mostrar = c.touched || this.tentou();
    if (campo === 'confirmacao') return mostrar && (c.invalid || this.form.hasError('senhasDiferentes'));
    return mostrar && c.invalid;
  }

  salvar(): void {
    this.tentou.set(true);
    if (this.form.invalid || this.salvando()) {
      this.form.markAllAsTouched();
      return;
    }
    const { senhaAtual, novaSenha } = this.form.getRawValue();
    this.salvando.set(true);
    this.erro.set(null);
    this.auth
      .trocarSenhaFuncionario(senhaAtual, novaSenha)
      .pipe(finalize(() => this.salvando.set(false)))
      .subscribe({
        next: () => this.trocada.emit(),
        error: e => this.erro.set(e?.status === 401 ? 'A senha atual não confere.' : mensagemDeErro(e))
      });
  }
}
