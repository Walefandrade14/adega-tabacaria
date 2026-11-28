import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ContaService } from '../../core/services/conta.service';
import { PrivacidadeConta } from './privacidade-conta';

describe('PrivacidadeConta', () => {
  let conta: { meusDados: jasmine.Spy; excluirConta: jasmine.Spy };
  let tela: ComponentFixture<PrivacidadeConta>;
  let raiz: HTMLElement;

  beforeEach(() => {
    conta = { meusDados: jasmine.createSpy('meusDados'), excluirConta: jasmine.createSpy('excluirConta') };
    TestBed.configureTestingModule({
      imports: [PrivacidadeConta],
      providers: [provideRouter([]), { provide: ContaService, useValue: conta }]
    });
    tela = TestBed.createComponent(PrivacidadeConta);
    raiz = tela.nativeElement;
    tela.detectChanges();
  });

  function botao(texto: string): HTMLButtonElement {
    return Array.from(raiz.querySelectorAll('button')).find(b => b.textContent?.includes(texto)) as HTMLButtonElement;
  }

  function abrirEPreencher(senha: string, entendi: boolean): void {
    botao('Excluir minha conta').click();
    tela.detectChanges();
    tela.componentInstance.form.setValue({ senha, entendi });
    tela.detectChanges();
  }

  it('baixa o JSON com os dados', () => {
    conta.meusDados.and.returnValue(of(new Blob(['{}'], { type: 'application/json' })));
    const clique = spyOn(HTMLAnchorElement.prototype, 'click');
    botao('Baixar meus dados').click();
    expect(conta.meusDados).toHaveBeenCalled();
    expect(clique).toHaveBeenCalled();
  });

  it('só libera a exclusão depois de marcar que entendeu', () => {
    abrirEPreencher('segredo123', false);
    expect(botao('Excluir definitivamente').disabled).toBeTrue();
    tela.componentInstance.form.controls.entendi.setValue(true);
    tela.detectChanges();
    expect(botao('Excluir definitivamente').disabled).toBeFalse();
  });

  it('senha errada mostra o motivo e não sai da tela', () => {
    conta.excluirConta.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'A senha não confere.' } })));
    const excluida = jasmine.createSpy('excluida');
    tela.componentInstance.excluida.subscribe(excluida);
    abrirEPreencher('errada', true);
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    tela.detectChanges();
    expect(raiz.querySelector('[role=alert]')?.textContent).toContain('A senha não confere.');
    expect(excluida).not.toHaveBeenCalled();
  });

  it('com a senha certa avisa a página que a conta foi excluída', () => {
    conta.excluirConta.and.returnValue(of(undefined));
    const excluida = jasmine.createSpy('excluida');
    tela.componentInstance.excluida.subscribe(excluida);
    abrirEPreencher('segredo123', true);
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(conta.excluirConta).toHaveBeenCalledWith('segredo123');
    expect(excluida).toHaveBeenCalled();
  });
});
