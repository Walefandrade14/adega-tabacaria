package br.com.loudfeliz.web;

import br.com.loudfeliz.config.CookieDeSessao;
import br.com.loudfeliz.dto.CalculoResponse;
import br.com.loudfeliz.dto.CarrinhoRequest;
import br.com.loudfeliz.dto.ClienteResponse;
import br.com.loudfeliz.dto.EnderecoRequest;
import br.com.loudfeliz.dto.EnderecoResponse;
import br.com.loudfeliz.dto.ExcluirContaRequest;
import br.com.loudfeliz.dto.MeusDadosResponse;
import br.com.loudfeliz.dto.PagamentoRequest;
import br.com.loudfeliz.dto.PagamentoResponse;
import br.com.loudfeliz.dto.PedidoResponse;
import br.com.loudfeliz.dto.PerfilRequest;
import br.com.loudfeliz.dto.SenhaRequest;
import br.com.loudfeliz.dto.TokenResponse;
import br.com.loudfeliz.servico.ClienteServico;
import br.com.loudfeliz.servico.PagamentoServico;
import br.com.loudfeliz.servico.PedidoServico;
import br.com.loudfeliz.servico.PrivacidadeServico;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "3. Cliente: conta, carrinho e pedidos")
@SecurityRequirement(name = "bearer")
@RestController
@RequestMapping("/api")
public class ClienteController {

    private final ClienteServico clientes;
    private final PedidoServico pedidos;
    private final PagamentoServico pagamentos;
    private final CookieDeSessao cookies;
    private final PrivacidadeServico privacidade;

    public ClienteController(ClienteServico clientes, PedidoServico pedidos, PagamentoServico pagamentos, CookieDeSessao cookies,
            PrivacidadeServico privacidade) {
        this.clientes = clientes;
        this.pedidos = pedidos;
        this.pagamentos = pagamentos;
        this.cookies = cookies;
        this.privacidade = privacidade;
    }

    @GetMapping("/clientes/me")
    public ClienteResponse perfil(@AuthenticationPrincipal Jwt jwt) {
        return clientes.perfil(Usuario.id(jwt));
    }

    @Operation(summary = "Atualiza nome e telefone; o CPF pode ser informado uma vez, se a conta ainda não tem (e-mail e nascimento não mudam)")
    @PutMapping("/clientes/me")
    public ClienteResponse atualizarPerfil(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PerfilRequest requisicao) {
        return clientes.atualizarPerfil(Usuario.id(jwt), requisicao);
    }

    @Operation(summary = "Troca a senha e devolve um token novo; os tokens antigos deixam de valer")
    @PutMapping("/clientes/me/senha")
    public TokenResponse alterarSenha(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SenhaRequest requisicao,
            HttpServletRequest http, HttpServletResponse resposta) {
        TokenResponse token = clientes.alterarSenha(Usuario.id(jwt), requisicao);
        cookies.gravar(http, resposta, token);
        return token;
    }

    @Operation(summary = "LGPD: baixa em JSON todos os dados pessoais, endereços e pedidos do cliente")
    @GetMapping("/clientes/me/dados")
    public ResponseEntity<MeusDadosResponse> meusDados(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("meus-dados-loudfeliz.json").build().toString())
                .cacheControl(CacheControl.noStore())
                .body(privacidade.exportar(Usuario.id(jwt)));
    }

    @Operation(summary = "LGPD: exclui a conta (confirma com a senha). Os dados pessoais são anonimizados e os pedidos ficam só para a contabilidade")
    @DeleteMapping("/clientes/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluirConta(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ExcluirContaRequest requisicao,
            HttpServletRequest http, HttpServletResponse resposta) {
        privacidade.excluirConta(Usuario.id(jwt), requisicao.senha());
        cookies.apagar(http, resposta);
    }

    @GetMapping("/clientes/me/enderecos")
    public List<EnderecoResponse> enderecos(@AuthenticationPrincipal Jwt jwt) {
        return clientes.listarEnderecos(Usuario.id(jwt));
    }

    @PostMapping("/clientes/me/enderecos")
    @ResponseStatus(HttpStatus.CREATED)
    public EnderecoResponse adicionarEndereco(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody EnderecoRequest requisicao) {
        return clientes.adicionarEndereco(Usuario.id(jwt), requisicao);
    }

    @Operation(summary = "Edita o endereço. Se ele já foi usado em pedido, o antigo fica guardado no histórico e volta um id novo")
    @PutMapping("/clientes/me/enderecos/{id}")
    public EnderecoResponse atualizarEndereco(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody EnderecoRequest requisicao) {
        return clientes.atualizarEndereco(Usuario.id(jwt), id, requisicao);
    }

    @DeleteMapping("/clientes/me/enderecos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerEndereco(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        clientes.removerEndereco(Usuario.id(jwt), id);
    }

    @Operation(summary = "Simula o carrinho: combos (RN03), taxa (RN09), mínimo (RN05) e problemas, sem gravar")
    @PostMapping("/carrinho/simular")
    public CalculoResponse simular(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CarrinhoRequest requisicao) {
        return pedidos.simular(Usuario.id(jwt), requisicao);
    }

    @Operation(summary = "Cria o pedido (fica ABERTO até o pagamento ser aprovado — RN07)")
    @PostMapping("/pedidos")
    @ResponseStatus(HttpStatus.CREATED)
    public PedidoResponse criarPedido(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CarrinhoRequest requisicao) {
        return pedidos.criar(Usuario.id(jwt), requisicao);
    }

    @GetMapping("/pedidos")
    public List<PedidoResponse> meusPedidos(@AuthenticationPrincipal Jwt jwt) {
        return pedidos.listarDoCliente(Usuario.id(jwt));
    }

    @GetMapping("/pedidos/{id}")
    public PedidoResponse meuPedido(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return pedidos.buscarDoCliente(Usuario.id(jwt), id);
    }

    @Operation(summary = "Paga o pedido. Cartão e dinheiro aprovam na hora; Pix fica pendente até a confirmação (simulada)")
    @PostMapping("/pedidos/{id}/pagamentos")
    @ResponseStatus(HttpStatus.CREATED)
    public PagamentoResponse pagar(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody PagamentoRequest requisicao) {
        return pagamentos.pagarComoCliente(Usuario.id(jwt), id, requisicao);
    }

    @Operation(summary = "Confirma o Pix pelo cliente: só no modo simulado (app.pagamento.simulado); fora dele quem confirma é a loja")
    @PostMapping("/pagamentos/{id}/confirmar-pix")
    public PagamentoResponse confirmarPix(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return pagamentos.confirmarPix(id, Usuario.id(jwt));
    }

    @Operation(summary = "Cancela o pedido antes da separação, com estorno (RN08)")
    @PostMapping("/pedidos/{id}/cancelar")
    public PedidoResponse cancelar(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return pedidos.cancelarPeloCliente(Usuario.id(jwt), id);
    }
}
