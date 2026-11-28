import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { mensagemDeErro } from './erro-api';

function erro(status: number, corpo: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: corpo });
}

describe('mensagemDeErro', () => {
  it('explica tempo esgotado e servidor fora do ar', () => {
    expect(mensagemDeErro(new TimeoutError())).toContain('demorou demais');
    expect(mensagemDeErro(erro(0))).toContain('Não foi possível falar com o servidor');
  });

  it('mostra o primeiro campo inválido com nome amigável', () => {
    expect(mensagemDeErro(erro(400, { detail: 'Confira os campos', campos: { cpf: 'CPF inválido' } }))).toBe('CPF: CPF inválido');
    expect(mensagemDeErro(erro(400, { campos: { apelido: 'muito longo' } }))).toBe('apelido: muito longo');
  });

  it('usa o detail da API nas regras de negócio', () => {
    expect(mensagemDeErro(erro(422, { regra: 'RN05', detail: 'O pedido mínimo para delivery é R$ 35,00.' }))).toBe(
      'O pedido mínimo para delivery é R$ 35,00.'
    );
  });

  it('trata perfil sem acesso, sessão e erro do servidor', () => {
    expect(mensagemDeErro(erro(403, { detail: 'qualquer' }))).toBe('Seu perfil não tem acesso a esta área.');
    expect(mensagemDeErro(erro(401))).toBe('Faça login para continuar.');
    expect(mensagemDeErro(erro(500, { codigo: 'abc' }))).toContain('O servidor está com problemas');
  });

  it('cai na mensagem padrão quando não sabe o que houve', () => {
    expect(mensagemDeErro(new Error('x'))).toBe('Não foi possível concluir agora. Tente de novo.');
    expect(mensagemDeErro(erro(418), 'Padrão da tela')).toBe('Padrão da tela');
  });
});
