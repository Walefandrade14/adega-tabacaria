package br.com.loudfeliz.web;

import br.com.loudfeliz.config.CookieDeSessao;
import br.com.loudfeliz.dto.SenhaRequest;
import br.com.loudfeliz.dto.TokenResponse;
import br.com.loudfeliz.servico.FuncionarioServico;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "6. Admin: pedidos e PDV")
@RestController
@RequestMapping("/api/admin/me")
@SecurityRequirement(name = "bearer")
public class AdminContaController {

    private final FuncionarioServico funcionarios;
    private final CookieDeSessao cookies;

    public AdminContaController(FuncionarioServico funcionarios, CookieDeSessao cookies) {
        this.funcionarios = funcionarios;
        this.cookies = cookies;
    }

    @Operation(summary = "O funcionário troca a própria senha; as sessões antigas dele deixam de valer")
    @PutMapping("/senha")
    public TokenResponse trocarSenha(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SenhaRequest requisicao,
            HttpServletRequest http, HttpServletResponse resposta) {
        TokenResponse token = funcionarios.trocarPropriaSenha(Usuario.id(jwt), requisicao);
        cookies.gravar(http, resposta, token);
        return token;
    }
}
