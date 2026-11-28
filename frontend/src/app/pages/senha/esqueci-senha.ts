import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/erro-api';

@Component({
  selector: 'app-esqueci-senha',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './esqueci-senha.html',
  styleUrl: './senha.css'
})
export class EsqueciSenha {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  readonly enviando = signal(false);
  readonly tentou = signal(false);
  readonly erro = signal<string | null>(null);
  readonly enviadoPara = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(160)]]
  });

  invalido(): boolean {
    const c = this.form.controls.email;
    return c.invalid && (c.touched || this.tentou());
  }

  enviar(): void {
    this.tentou.set(true);
    if (this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    const email = this.form.controls.email.value.trim();
    this.enviando.set(true);
    this.erro.set(null);
    this.auth
      .esqueciSenha(email)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => this.enviadoPara.set(email),
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }

  pedirDeNovo(): void {
    this.enviadoPara.set(null);
    this.tentou.set(false);
  }
}
