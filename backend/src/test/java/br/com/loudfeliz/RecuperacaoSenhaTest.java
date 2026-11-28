package br.com.loudfeliz;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.loudfeliz.dominio.Fuso;
import br.com.loudfeliz.repositorio.RedefinicaoSenhaRepositorio;
import br.com.loudfeliz.servico.EnvioDeEmail;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@ActiveProfiles("test")
class RecuperacaoSenhaTest {

    private static final String LINK_INVALIDO = "O link de redefinição é inválido ou já expirou. Peça um novo.";

    @Autowired
    private WebApplicationContext contexto;

    @Autowired
    private RedefinicaoSenhaRepositorio redefinicoes;

    @MockitoBean
    private EnvioDeEmail email;

    private MockMvc mvc;

    @BeforeEach
    void preparar() {
        mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
        Mockito.reset(email);
    }

    @Test
    void linkDoEmailTrocaASenhaUmaVezSoEDerrubaAsSessoesAntigas() throws Exception {
        String conta = novoEmail();
        String sessaoAntiga = cadastrar(conta, "antiga123");

        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta.toUpperCase()), 202);
        String link = ultimoLink(conta, 1);
        assertTrue(link.startsWith("http://localhost:4200/redefinir-senha?token="), link);
        String token = token(link);
        assertTrue(token.length() >= 40);
        assertTrue(redefinicoes.findAll().stream().noneMatch(r -> r.getTokenHash().equals(token)));

        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token, "novaSenha1"), 204);
        chamar(get("/api/clientes/me"), sessaoAntiga, null, 401);
        chamar(post("/api/auth/login"), null, corpoLogin(conta, "antiga123"), 401);
        chamar(post("/api/auth/login"), null, corpoLogin(conta, "novaSenha1"), 200);

        String repetido = chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token, "outraSenha1"), 400);
        assertEquals(LINK_INVALIDO, JsonPath.read(repetido, "$.detail"));
    }

    @Test
    void emailSemContaRespondeIgualENaoEnviaNada() throws Exception {
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail("ninguem-" + UUID.randomUUID() + "@teste.com"), 202);
        verify(email, never()).redefinicaoDeSenha(anyString(), anyString(), anyString());
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail("nao-e-email"), 400);
    }

    @Test
    void noMaximoTresEmailsPorHoraParaAMesmaConta() throws Exception {
        String conta = novoEmail();
        cadastrar(conta, "segredo123");
        for (int i = 0; i < 5; i++) {
            chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta), 202);
        }
        verify(email, times(3)).redefinicaoDeSenha(eq(conta), anyString(), anyString());
    }

    @Test
    void pedirDeNovoInvalidaOLinkAnterior() throws Exception {
        String conta = novoEmail();
        cadastrar(conta, "segredo123");
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta), 202);
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta), 202);
        ArgumentCaptor<String> links = ArgumentCaptor.forClass(String.class);
        verify(email, times(2)).redefinicaoDeSenha(eq(conta), anyString(), links.capture());
        List<String> enviados = links.getAllValues();
        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token(enviados.get(0)), "novaSenha1"), 400);
        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token(enviados.get(1)), "novaSenha1"), 204);
    }

    @Test
    void linkVencidoInventadoOuSenhaCurtaNaoServem() throws Exception {
        String conta = novoEmail();
        cadastrar(conta, "segredo123");
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta), 202);
        String token = token(ultimoLink(conta, 1));

        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token, "123"), 400);
        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir("inventado-" + UUID.randomUUID(), "novaSenha1"), 400);

        redefinicoes.findAll().stream()
                .filter(r -> r.getUsadoEm() == null && r.getCliente().getId() != null)
                .forEach(r -> {
                    r.setExpiraEm(Fuso.agora().minusMinutes(1));
                    redefinicoes.save(r);
                });
        String vencido = chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token, "novaSenha1"), 400);
        assertEquals(LINK_INVALIDO, JsonPath.read(vencido, "$.detail"));
        chamar(post("/api/auth/login"), null, corpoLogin(conta, "segredo123"), 200);
    }

    @Test
    void redefinirDesbloqueiaOLoginTravadoPorTentativas() throws Exception {
        String conta = novoEmail();
        cadastrar(conta, "segredo123");
        for (int i = 0; i < 5; i++) {
            chamar(post("/api/auth/login"), null, corpoLogin(conta, "errada" + i), 401);
        }
        chamar(post("/api/auth/login"), null, corpoLogin(conta, "segredo123"), 429);
        chamar(post("/api/auth/senha/esqueci"), null, corpoEmail(conta), 202);
        chamar(post("/api/auth/senha/redefinir"), null, corpoRedefinir(token(ultimoLink(conta, 1)), "novaSenha1"), 204);
        chamar(post("/api/auth/login"), null, corpoLogin(conta, "novaSenha1"), 200);
    }

    private String ultimoLink(String conta, int vezes) {
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(email, times(vezes)).redefinicaoDeSenha(eq(conta), eq("Rita Recupera"), link.capture());
        return link.getValue();
    }

    private static String token(String link) {
        return link.substring(link.indexOf("token=") + "token=".length());
    }

    private String cadastrar(String conta, String senha) throws Exception {
        String corpo = """
                {"aceiteTermos":true,"nome":"Rita Recupera","dataNascimento":"1990-04-12","email":"%s","senha":"%s"}""".formatted(conta, senha);
        return JsonPath.read(chamar(post("/api/auth/cadastro"), null, corpo, 201), "$.token");
    }

    private static String novoEmail() {
        return "rec-" + UUID.randomUUID().toString().substring(0, 8) + "@teste.com";
    }

    private static String corpoEmail(String conta) {
        return "{\"email\":\"%s\"}".formatted(conta);
    }

    private static String corpoRedefinir(String token, String senha) {
        return "{\"token\":\"%s\",\"novaSenha\":\"%s\"}".formatted(token, senha);
    }

    private static String corpoLogin(String conta, String senha) {
        return "{\"email\":\"%s\",\"senha\":\"%s\"}".formatted(conta, senha);
    }

    private String chamar(MockHttpServletRequestBuilder requisicao, String token, String corpo, int esperado) throws Exception {
        if (token != null) {
            requisicao.header("Authorization", "Bearer " + token);
        }
        if (corpo != null) {
            requisicao.contentType(MediaType.APPLICATION_JSON).content(corpo);
        }
        return mvc.perform(requisicao).andExpect(status().is(esperado)).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
    }
}
