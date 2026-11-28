package br.com.loudfeliz.web;

import br.com.loudfeliz.config.CookieDeSessao;
import br.com.loudfeliz.dto.CadastroRequest;
import br.com.loudfeliz.dto.EsqueciSenhaRequest;
import br.com.loudfeliz.dto.LoginFuncionarioRequest;
import br.com.loudfeliz.dto.LoginRequest;
import br.com.loudfeliz.dto.RedefinirSenhaRequest;
import br.com.loudfeliz.dto.TokenResponse;
import br.com.loudfeliz.servico.AutenticacaoServico;
import br.com.loudfeliz.servico.RecuperacaoSenhaServico;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "2. Autenticação")
@RestController
@RequestMapping("/api/auth")
public class AutenticacaoController {

    private final AutenticacaoServico autenticacao;
    private final CookieDeSessao cookies;
    private final RecuperacaoSenhaServico recuperacao;

    public AutenticacaoController(AutenticacaoServico autenticacao, CookieDeSessao cookies, RecuperacaoSenhaServico recuperacao) {
        this.autenticacao = autenticacao;
        this.cookies = cookies;
        this.recuperacao = recuperacao;
    }

    @Operation(summary = "Cadastro de cliente (CPF opcional; data de nascimento obrigatória — RN01/RN06). Grava a sessão em cookie HttpOnly")
    @PostMapping("/cadastro")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse cadastrar(@Valid @RequestBody CadastroRequest requisicao, HttpServletRequest http, HttpServletResponse resposta) {
        return comCookie(autenticacao.cadastrar(requisicao), http, resposta);
    }

    @Operation(summary = "Login de cliente. O site usa o cookie HttpOnly; o token no corpo serve para Postman e Swagger")
    @PostMapping("/login")
    public TokenResponse entrar(@Valid @RequestBody LoginRequest requisicao, HttpServletRequest http, HttpServletResponse resposta) {
        return comCookie(autenticacao.entrarCliente(requisicao), http, resposta);
    }

    @Operation(summary = "Login de funcionário (dono, caixa, entregador, estoque)")
    @PostMapping("/funcionarios/login")
    public TokenResponse entrarFuncionario(@Valid @RequestBody LoginFuncionarioRequest requisicao, HttpServletRequest http, HttpServletResponse resposta) {
        return comCookie(autenticacao.entrarFuncionario(requisicao), http, resposta);
    }

    @Operation(summary = "Encerra a sessão do navegador apagando o cookie")
    @PostMapping("/sair")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sair(HttpServletRequest http, HttpServletResponse resposta) {
        cookies.apagar(http, resposta);
    }

    @Operation(summary = "Esqueci a senha: manda por e-mail um link que vale 30 minutos. Responde 202 sempre, exista ou não a conta")
    @PostMapping("/senha/esqueci")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void esqueciSenha(@Valid @RequestBody EsqueciSenhaRequest requisicao) {
        recuperacao.solicitar(requisicao.email());
    }

    @Operation(summary = "Cria a senha nova com o token do link. Derruba as sessões antigas do cliente")
    @PostMapping("/senha/redefinir")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void redefinirSenha(@Valid @RequestBody RedefinirSenhaRequest requisicao, HttpServletRequest http, HttpServletResponse resposta) {
        recuperacao.redefinir(requisicao.token(), requisicao.novaSenha());
        cookies.apagar(http, resposta);
    }

    private TokenResponse comCookie(TokenResponse token, HttpServletRequest http, HttpServletResponse resposta) {
        cookies.gravar(http, resposta, token);
        return token;
    }
}
