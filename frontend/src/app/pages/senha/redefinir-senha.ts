import { Component, OnInit, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/erro-api';

function senhasIguais(grupo: AbstractControl): ValidationErrors | null {
  const nova = grupo.get('novaSenha')?.value;
  const confirmacao = grupo.get('confirmacao')?.value;
  return nova && confirmacao && nova !== confirmacao ? { senhasDiferentes: true } : null;
}

@Component({
  selector: 'app-redefinir-senha',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './redefinir-senha.html',
  styleUrl: './senha.css'
})
export class RedefinirSenha implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly token = input<string>();

  readonly chave = signal<string | null>(null);
  readonly enviando = signal(false);
  readonly tentou = signal(false);
  readonly erro = signal<string | null>(null);
  readonly linkInvalido = signal(false);
  readonly verSenha = signal(false);

  readonly form = this.fb.nonNullable.group(
    {
      novaSenha: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(72)]],
      confirmacao: ['', Validators.required]
    },
    { validators: senhasIguais }
  );

  ngOnInit(): void {
    const token = (this.token() ?? '').trim();
    this.chave.set(token || null);
    if (token) {
      this.router.navigateByUrl('/redefinir-senha', { replaceUrl: true });
    }
  }

  invalido(campo: 'novaSenha' | 'confirmacao'): boolean {
    const c = this.form.controls[campo];
    const mostrar = c.touched || this.tentou();
    if (campo === 'confirmacao') return mostrar && (c.invalid || this.form.hasError('senhasDiferentes'));
    return mostrar && c.invalid;
  }

  enviar(): void {
    const token = this.chave();
    this.tentou.set(true);
    if (!token || this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    this.auth
      .redefinirSenha(token, this.form.controls.novaSenha.value)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => this.router.navigate(['/entrar'], { queryParams: { redefinida: 1 } }),
        error: e => {
          if (e?.status === 400 && !e?.error?.campos) this.linkInvalido.set(true);
          this.erro.set(mensagemDeErro(e));
        }
      });
  }
}
