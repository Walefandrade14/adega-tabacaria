import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { PainelSenha } from './painel-senha';

describe('PainelSenha', () => {
  let auth: { trocarSenhaFuncionario: jasmine.Spy };
  let tela: ComponentFixture<PainelSenha>;

  beforeEach(() => {
    auth = { trocarSenhaFuncionario: jasmine.createSpy('trocarSenhaFuncionario') };
    TestBed.configureTestingModule({ imports: [PainelSenha], providers: [{ provide: AuthService, useValue: auth }] });
    tela = TestBed.createComponent(PainelSenha);
    tela.detectChanges();
  });

  function enviar(atual: string, nova: string, confirmacao: string): void {
    tela.componentInstance.form.setValue({ senhaAtual: atual, novaSenha: nova, confirmacao });
    (tela.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    tela.detectChanges();
  }

  it('não envia com a confirmação diferente', () => {
    enviar('velha123', 'nova1234', 'outra123');
    expect(auth.trocarSenhaFuncionario).not.toHaveBeenCalled();
    expect(tela.nativeElement.textContent).toContain('As senhas não são iguais.');
  });

  it('não envia senha nova curta', () => {
    enviar('velha123', '123', '123');
    expect(auth.trocarSenhaFuncionario).not.toHaveBeenCalled();
    expect(tela.nativeElement.textContent).toContain('Use de 6 a 72 caracteres.');
  });

  it('troca a senha e avisa o painel', () => {
    auth.trocarSenhaFuncionario.and.returnValue(of({}));
    const trocada = jasmine.createSpy('trocada');
    tela.componentInstance.trocada.subscribe(trocada);
    enviar('velha123', 'nova1234', 'nova1234');
    expect(auth.trocarSenhaFuncionario).toHaveBeenCalledWith('velha123', 'nova1234');
    expect(trocada).toHaveBeenCalled();
  });

  it('senha atual errada vira mensagem clara', () => {
    auth.trocarSenhaFuncionario.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    enviar('errada1', 'nova1234', 'nova1234');
    expect(tela.nativeElement.querySelector('[role=alert]').textContent).toContain('A senha atual não confere.');
  });

  it('Esc fecha a janela', () => {
    const fechar = jasmine.createSpy('fechar');
    tela.componentInstance.fechar.subscribe(fechar);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fechar).toHaveBeenCalled();
  });
});
