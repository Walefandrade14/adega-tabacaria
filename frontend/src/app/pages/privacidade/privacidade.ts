import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LOJA, linkWhatsapp } from '../../core/loja';

@Component({
  selector: 'app-privacidade',
  imports: [RouterLink],
  templateUrl: './privacidade.html',
  styleUrl: './privacidade.css'
})
export class Privacidade {
  readonly loja = LOJA;
  readonly whatsapp = linkWhatsapp('Olá! Quero falar sobre os meus dados pessoais (LGPD).');
  readonly atualizadaEm = '28/11/2026';
}
