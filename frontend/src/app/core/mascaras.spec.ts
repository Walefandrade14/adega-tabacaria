import { FormControl, FormGroup } from '@angular/forms';
import {
  cpfValido,
  formatarCep,
  formatarCpf,
  formatarTelefone,
  idadeEm,
  somenteDigitos,
  validadorCpf,
  validadorNascimento,
  validadorSenhasIguais
} from './mascaras';

describe('máscaras', () => {
  it('tira tudo que não é dígito', () => {
    expect(somenteDigitos('123.456.789-09')).toBe('12345678909');
    expect(somenteDigitos(null)).toBe('');
    expect(somenteDigitos(undefined)).toBe('');
  });

  it('formata o CPF conforme a pessoa digita', () => {
    expect(formatarCpf('123')).toBe('123');
    expect(formatarCpf('1234')).toBe('123.4');
    expect(formatarCpf('1234567')).toBe('123.456.7');
    expect(formatarCpf('1234567890')).toBe('123.456.789-0');
    expect(formatarCpf('12345678909')).toBe('123.456.789-09');
    expect(formatarCpf('123456789099999')).toBe('123.456.789-09');
  });

  it('formata telefone fixo e celular', () => {
    expect(formatarTelefone('')).toBe('');
    expect(formatarTelefone('1')).toBe('(1');
    expect(formatarTelefone('11987')).toBe('(11) 987');
    expect(formatarTelefone('1133334444')).toBe('(11) 3333-4444');
    expect(formatarTelefone('11987654321')).toBe('(11) 98765-4321');
  });

  it('formata o CEP', () => {
    expect(formatarCep('01001')).toBe('01001');
    expect(formatarCep('01001000')).toBe('01001-000');
    expect(formatarCep('01001-000123')).toBe('01001-000');
  });

  it('confere os dígitos do CPF', () => {
    expect(cpfValido('529.982.247-25')).toBeTrue();
    expect(cpfValido('52998224725')).toBeTrue();
    expect(cpfValido('529.982.247-26')).toBeFalse();
    expect(cpfValido('111.111.111-11')).toBeFalse();
    expect(cpfValido('123')).toBeFalse();
  });

  it('calcula a idade considerando se o aniversário já passou', () => {
    const hoje = new Date(2026, 10, 28);
    expect(idadeEm('2008-11-28', hoje)).toBe(18);
    expect(idadeEm('2008-11-29', hoje)).toBe(17);
    expect(idadeEm('2008-12-01', hoje)).toBe(17);
    expect(idadeEm('28/11/2008', hoje)).toBeNull();
  });

  it('validadores de formulário', () => {
    expect(validadorCpf(new FormControl(''))).toBeNull();
    expect(validadorCpf(new FormControl('529.982.247-25'))).toBeNull();
    expect(validadorCpf(new FormControl('529.982.247-00'))).toEqual({ cpf: true });
    expect(validadorNascimento(new FormControl('1990-05-10'))).toBeNull();
    expect(validadorNascimento(new FormControl('3000-01-01'))).toEqual({ data: true });
    const iguais = new FormGroup({ senha: new FormControl('abc123'), confirmacao: new FormControl('abc123') });
    const diferentes = new FormGroup({ senha: new FormControl('abc123'), confirmacao: new FormControl('abc124') });
    expect(validadorSenhasIguais(iguais)).toBeNull();
    expect(validadorSenhasIguais(diferentes)).toEqual({ senhasDiferentes: true });
  });
});
