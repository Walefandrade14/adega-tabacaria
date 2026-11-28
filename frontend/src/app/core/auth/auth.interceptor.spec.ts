import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AvisosService } from '../avisos.service';
import { Sessao } from '../models/auth';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const API = environment.apiUrl;
const NAO_AUTORIZADO = { status: 401, statusText: 'Unauthorized' };

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;
  let sessao: WritableSignal<Sessao | null>;
  let auth: { sessao: WritableSignal<Sessao | null>; funcionario: jasmine.Spy; encerrarLocal: jasmine.Spy };
  let avisos: { mostrar: jasmine.Spy };

  beforeEach(() => {
    sessao = signal<Sessao | null>({ tipo: 'Bearer', expiraEm: '2099-01-01T00:00:00Z', nome: 'Ana', perfil: 'CLIENTE' });
    auth = {
      sessao,
      funcionario: jasmine.createSpy('funcionario').and.returnValue(false),
      encerrarLocal: jasmine.createSpy('encerrarLocal').and.callFake(() => sessao.set(null))
    };
    avisos = { mostrar: jasmine.createSpy('mostrar') };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: AvisosService, useValue: avisos }
      ]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    document.cookie = 'XSRF-TOKEN=token-csrf; path=/';
  });

  afterEach(() => {
    backend.verify();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('leva o cookie da sessão nas chamadas à API, sem o cabeçalho CSRF em leitura', () => {
    http.get(`${API}/produtos`).subscribe();
    const req = backend.expectOne(`${API}/produtos`);
    expect(req.request.withCredentials).toBeTrue();
    expect(req.request.headers.has('X-XSRF-TOKEN')).toBeFalse();
    req.flush([]);
  });

  it('copia o cookie XSRF-TOKEN para o cabeçalho em escrita', () => {
    http.post(`${API}/carrinho/simular`, {}).subscribe();
    const req = backend.expectOne(`${API}/carrinho/simular`);
    expect(req.request.headers.get('X-XSRF-TOKEN')).toBe('token-csrf');
    req.flush({});
  });

  it('não mexe em chamadas para fora da API', () => {
    http.post('https://viacep.com.br/ws/01001000/json/', {}).subscribe();
    const req = backend.expectOne('https://viacep.com.br/ws/01001000/json/');
    expect(req.request.withCredentials).toBeFalse();
    expect(req.request.headers.has('X-XSRF-TOKEN')).toBeFalse();
    req.flush({});
  });

  it('401 numa leitura encerra a sessão, avisa e tenta de novo uma vez', () => {
    let resposta: unknown;
    http.get(`${API}/produtos`).subscribe(r => (resposta = r));
    backend.expectOne(`${API}/produtos`).flush({}, NAO_AUTORIZADO);
    expect(auth.encerrarLocal).toHaveBeenCalled();
    expect(avisos.mostrar).toHaveBeenCalledWith(jasmine.objectContaining({ texto: jasmine.stringContaining('sessão expirou') }));
    backend.expectOne(`${API}/produtos`).flush([{ id: 1 }]);
    expect(resposta).toEqual([{ id: 1 }]);
  });

  it('não repete escrita que voltou 401', () => {
    let erro: HttpErrorResponse | undefined;
    http.post(`${API}/pedidos`, {}).subscribe({ error: e => (erro = e) });
    backend.expectOne(`${API}/pedidos`).flush({}, NAO_AUTORIZADO);
    expect(erro?.status).toBe(401);
    backend.expectNone(`${API}/pedidos`);
  });

  it('manda o cliente para o login quando a sessão cai numa área restrita', () => {
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);
    spyOnProperty(router, 'url').and.returnValue('/minha-conta');
    http.get(`${API}/clientes/me`).subscribe({ error: () => {} });
    backend.expectOne(`${API}/clientes/me`).flush({}, NAO_AUTORIZADO);
    expect(navegar).toHaveBeenCalledWith(['/entrar'], { queryParams: { voltar: '/minha-conta' } });
    backend.expectOne(`${API}/clientes/me`).flush({}, NAO_AUTORIZADO);
    expect(auth.encerrarLocal).toHaveBeenCalledTimes(1);
  });

  it('funcionário vai para o login da equipe', () => {
    auth.funcionario.and.returnValue(true);
    const navegar = spyOn(router, 'navigate').and.resolveTo(true);
    spyOnProperty(router, 'url').and.returnValue('/admin');
    http.get(`${API}/admin/pedidos`).subscribe({ error: () => {} });
    backend.expectOne(`${API}/admin/pedidos`).flush({}, NAO_AUTORIZADO);
    expect(navegar).toHaveBeenCalledWith(['/admin/entrar'], { queryParams: { voltar: '/admin' } });
    backend.expectOne(`${API}/admin/pedidos`).flush([]);
  });

  it('login errado passa direto, sem derrubar a sessão', () => {
    let erro: HttpErrorResponse | undefined;
    http.post(`${API}/auth/login`, {}).subscribe({ error: e => (erro = e) });
    backend.expectOne(`${API}/auth/login`).flush({}, NAO_AUTORIZADO);
    expect(erro?.status).toBe(401);
    expect(auth.encerrarLocal).not.toHaveBeenCalled();
  });
});
