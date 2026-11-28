import { Component, inject, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { mensagemDeErro } from '../../core/erro-api';
import { ContaService } from '../../core/services/conta.service';

@Component({
  selector: 'app-privacidade-conta',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './privacidade-conta.html',
  styleUrl: './privacidade-conta.css'
})
export class PrivacidadeConta {
  private readonly conta = inject(ContaService);
  private readonly fb = inject(FormBuilder);

  readonly excluida = output<void>();
  readonly baixando = signal(false);
  readonly excluindo = signal(false);
  readonly confirmando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly tentou = signal(false);

  readonly form = this.fb.nonNullable.group({
    senha: ['', Validators.required],
    entendi: [false, Validators.requiredTrue]
  });

  baixar(): void {
    if (this.baixando()) return;
    this.baixando.set(true);
    this.erro.set(null);
    this.conta
      .meusDados()
      .pipe(finalize(() => this.baixando.set(false)))
      .subscribe({
        next: arquivo => {
          const url = URL.createObjectURL(arquivo);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'meus-dados-loudfeliz.json';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: e => this.erro.set(mensagemDeErro(e, 'Não foi possível gerar o arquivo agora.'))
      });
  }

  abrirExclusao(): void {
    this.confirmando.set(true);
    this.tentou.set(false);
    this.erro.set(null);
    this.form.reset({ senha: '', entendi: false });
  }

  excluir(): void {
    this.tentou.set(true);
    if (this.form.invalid || this.excluindo()) {
      this.form.markAllAsTouched();
      return;
    }
    this.excluindo.set(true);
    this.erro.set(null);
    this.conta
      .excluirConta(this.form.controls.senha.value)
      .pipe(finalize(() => this.excluindo.set(false)))
      .subscribe({
        next: () => this.excluida.emit(),
        error: e => this.erro.set(mensagemDeErro(e))
      });
  }
}
