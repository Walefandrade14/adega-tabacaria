import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { clienteGuard, funcionarioGuard } from './guards';

describe('guards', () => {
  let auth: { logado: jasmine.Spy; cliente: jasmine.Spy; funcionario: jasmine.Spy };

  beforeEach(() => {
    auth = {
      logado: jasmine.createSpy('logado').and.returnValue(true),
      cliente: jasmine.createSpy('cliente').and.returnValue(false),
      funcionario: jasmine.createSpy('funcionario').and.returnValue(false)
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });

  function rodar(guarda: typeof clienteGuard, url: string): boolean | string {
    const resultado = TestBed.runInInjectionContext(() => guarda({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
    return resultado instanceof UrlTree ? TestBed.inject(Router).serializeUrl(resultado) : (resultado as boolean);
  }

  it('cliente logado entra na área do cliente', () => {
    auth.cliente.and.returnValue(true);
    expect(rodar(clienteGuard, '/pedidos')).toBeTrue();
  });

  it('sem sessão vai para o login guardando a volta', () => {
    auth.logado.and.returnValue(false);
    expect(rodar(clienteGuard, '/pedidos/7')).toBe('/entrar?voltar=%2Fpedidos%2F7');
    expect(rodar(funcionarioGuard, '/admin')).toBe('/admin/entrar?voltar=%2Fadmin');
  });

  it('cliente não entra no painel e funcionário não entra na conta de cliente', () => {
    auth.cliente.and.returnValue(true);
    expect(rodar(funcionarioGuard, '/admin')).toBe('/admin/entrar?voltar=%2Fadmin');
    auth.cliente.and.returnValue(false);
    auth.funcionario.and.returnValue(true);
    expect(rodar(clienteGuard, '/minha-conta')).toBe('/entrar?voltar=%2Fminha-conta');
    expect(rodar(funcionarioGuard, '/admin')).toBeTrue();
  });
});
