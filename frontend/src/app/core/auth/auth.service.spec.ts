import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const API = environment.apiUrl;
const CHAVE = 'loudfeliz.sessao';
const FUTURO = '2099-01-01T00:00:00Z';

describe('AuthService', () => {
  let backend: HttpTestingController;

  function criar(): AuthService {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.removeItem(CHAVE));
  afterEach(() => {
    backend?.verify();
    localStorage.removeItem(CHAVE);
  });

  it('guarda a sessão no navegador sem o token', () => {
    const auth = criar();
    auth.entrar('ana@teste.com', 'segredo').subscribe();
    backend.expectOne(`${API}/auth/login`).flush({ token: 'eyJhbGciOi.xxx.yyy', tipo: 'Bearer', expiraEm: FUTURO, nome: 'Ana Souza', perfil: 'CLIENTE' });
    const guardado = localStorage.getItem(CHAVE) ?? '';
    expect(guardado).not.toContain('eyJ');
    expect(JSON.parse(guardado)).toEqual({ tipo: 'Bearer', expiraEm: FUTURO, nome: 'Ana Souza', perfil: 'CLIENTE' });
    expect(auth.cliente()).toBeTrue();
    expect(auth.funcionario()).toBeFalse();
    expect(auth.primeiroNome()).toBe('Ana');
  });

  it('descarta sessão vencida ou incompleta salva no navegador', () => {
    localStorage.setItem(CHAVE, JSON.stringify({ nome: 'Ana', perfil: 'CLIENTE', expiraEm: '2000-01-01T00:00:00Z' }));
    expect(criar().sessao()).toBeNull();
    TestBed.resetTestingModule();
    localStorage.setItem(CHAVE, JSON.stringify({ nome: 'Ana' }));
    expect(criar().sessao()).toBeNull();
  });

  it('logado() derruba a sessão que venceu durante o uso', () => {
    const auth = criar();
    auth.sessao.set({ tipo: 'Bearer', expiraEm: '2000-01-01T00:00:00Z', nome: 'Caixa', perfil: 'CAIXA' });
    localStorage.setItem(CHAVE, 'x');
    expect(auth.logado()).toBeFalse();
    expect(auth.sessao()).toBeNull();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('sair limpa o navegador e pede para a API apagar o cookie', () => {
    const auth = criar();
    auth.sessao.set({ tipo: 'Bearer', expiraEm: FUTURO, nome: 'Ana', perfil: 'CLIENTE' });
    auth.sair();
    expect(auth.sessao()).toBeNull();
    backend.expectOne(r => r.method === 'POST' && r.url === `${API}/auth/sair`).flush(null);
  });

  it('esqueci a senha e redefinir chamam a API e a redefinição encerra a sessão local', () => {
    const auth = criar();
    auth.sessao.set({ tipo: 'Bearer', expiraEm: FUTURO, nome: 'Ana', perfil: 'CLIENTE' });
    auth.esqueciSenha('ana@teste.com').subscribe();
    const pedido = backend.expectOne(`${API}/auth/senha/esqueci`);
    expect(pedido.request.body).toEqual({ email: 'ana@teste.com' });
    pedido.flush(null, { status: 202, statusText: 'Accepted' });
    auth.redefinirSenha('abc', 'nova1234').subscribe();
    const req = backend.expectOne(`${API}/auth/senha/redefinir`);
    expect(req.request.body).toEqual({ token: 'abc', novaSenha: 'nova1234' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(auth.sessao()).toBeNull();
  });

  it('funcionário troca a própria senha e a sessão nova é guardada', () => {
    const auth = criar();
    auth.trocarSenhaFuncionario('velha123', 'nova1234').subscribe();
    const req = backend.expectOne(`${API}/admin/me/senha`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ senhaAtual: 'velha123', novaSenha: 'nova1234' });
    req.flush({ token: 't', tipo: 'Bearer', expiraEm: FUTURO, nome: 'Rafa Entregas', perfil: 'ENTREGADOR' });
    expect(auth.funcionario()).toBeTrue();
    expect(auth.sessao()?.perfil).toBe('ENTREGADOR');
  });
});
