package br.com.loudfeliz.servico;

import br.com.loudfeliz.dominio.Cliente;
import br.com.loudfeliz.dominio.Endereco;
import br.com.loudfeliz.dominio.Fuso;
import br.com.loudfeliz.dominio.Pedido;
import br.com.loudfeliz.dominio.StatusPedido;
import br.com.loudfeliz.dto.MeusDadosResponse;
import br.com.loudfeliz.dto.PedidoResponse;
import br.com.loudfeliz.excecao.ConflitoException;
import br.com.loudfeliz.excecao.NaoEncontradoException;
import br.com.loudfeliz.excecao.RequisicaoInvalidaException;
import br.com.loudfeliz.repositorio.ClienteRepositorio;
import br.com.loudfeliz.repositorio.EnderecoRepositorio;
import br.com.loudfeliz.repositorio.PedidoRepositorio;
import br.com.loudfeliz.repositorio.RedefinicaoSenhaRepositorio;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PrivacidadeServico {

    public static final String NOME_EXCLUIDO = "Cliente excluído";
    private static final Logger log = LoggerFactory.getLogger(PrivacidadeServico.class);
    private static final Set<StatusPedido> FINALIZADOS = EnumSet.of(StatusPedido.CONCLUIDO, StatusPedido.CANCELADO);
    private static final String CONTROLADOR = "Adega & Tabacaria LouD Feliz no Simples";
    private static final String OBSERVACAO = "Cópia dos dados pessoais guardados sobre você (LGPD, art. 18). A senha não aparece porque só guardamos um hash dela.";

    private final SecureRandom aleatorio = new SecureRandom();
    private final ClienteRepositorio clientes;
    private final EnderecoRepositorio enderecos;
    private final PedidoRepositorio pedidos;
    private final RedefinicaoSenhaRepositorio redefinicoes;
    private final TentativasLogin tentativas;
    private final PasswordEncoder encoder;

    public PrivacidadeServico(ClienteRepositorio clientes, EnderecoRepositorio enderecos, PedidoRepositorio pedidos,
            RedefinicaoSenhaRepositorio redefinicoes, TentativasLogin tentativas, PasswordEncoder encoder) {
        this.clientes = clientes;
        this.enderecos = enderecos;
        this.pedidos = pedidos;
        this.redefinicoes = redefinicoes;
        this.tentativas = tentativas;
        this.encoder = encoder;
    }

    @Transactional(readOnly = true)
    public MeusDadosResponse exportar(Long clienteId) {
        Cliente c = cliente(clienteId);
        MeusDadosResponse.Titular titular = new MeusDadosResponse.Titular(c.getId(), c.getNome(), c.getEmail(), c.getCpf(),
                c.getDataNascimento(), c.getTelefone(), c.getCriadoEm(), c.getSenhaAlteradaEm(), c.getTermosAceitosEm());
        List<MeusDadosResponse.EnderecoExportado> lista = enderecos.findByClienteIdOrderByIdAsc(clienteId).stream()
                .map(e -> new MeusDadosResponse.EnderecoExportado(e.getId(), e.getApelido(), e.getLogradouro(), e.getNumero(),
                        e.getComplemento(), e.getBairro(), e.getCidade(), e.getUf(), e.getCep(), e.isPrincipal(), e.isArquivado()))
                .toList();
        List<PedidoResponse> historico = pedidos.findByClienteIdOrderByIdDesc(clienteId).stream().map(PedidoResponse::de).toList();
        return new MeusDadosResponse(Fuso.agora().truncatedTo(ChronoUnit.SECONDS), CONTROLADOR, OBSERVACAO, titular, lista, historico);
    }

    @Transactional
    public void excluirConta(Long clienteId, String senha) {
        Cliente cliente = cliente(clienteId);
        if (!encoder.matches(senha, cliente.getSenhaHash())) {
            throw new RequisicaoInvalidaException("A senha não confere.");
        }
        pedidos.findByClienteIdOrderByIdDesc(clienteId).stream()
                .filter(p -> !FINALIZADOS.contains(p.getStatus()))
                .map(Pedido::getId)
                .findFirst()
                .ifPresent(id -> {
                    throw new ConflitoException("O pedido #" + id + " ainda está em andamento. Espere ele ser concluído ou cancele antes de excluir a conta.");
                });
        String emailOriginal = cliente.getEmail();
        LocalDateTime agora = Fuso.agora().truncatedTo(ChronoUnit.SECONDS);
        cliente.setNome(NOME_EXCLUIDO);
        cliente.setCpf(null);
        cliente.setTelefone(null);
        cliente.setDataNascimento(LocalDate.of(1900, 1, 1));
        cliente.setEmail("excluido-" + cliente.getId() + "-" + sufixo() + "@anonimo.invalid");
        cliente.setSenhaHash(encoder.encode(sufixo() + sufixo()));
        cliente.setSenhaAlteradaEm(agora.equals(cliente.getSenhaAlteradaEm()) ? agora.plusSeconds(1) : agora);
        cliente.setExcluidoEm(agora);
        for (Endereco endereco : enderecos.findByClienteIdOrderByIdAsc(clienteId)) {
            endereco.setApelido(null);
            endereco.setLogradouro("Removido a pedido do titular");
            endereco.setNumero("-");
            endereco.setComplemento(null);
            endereco.setCep("00000000");
            endereco.setPrincipal(false);
            endereco.setArquivado(true);
        }
        redefinicoes.invalidarAbertas(clienteId, agora);
        tentativas.sucesso("cliente:" + emailOriginal.toLowerCase(Locale.ROOT));
        log.info("Conta do cliente {} excluída a pedido do titular: dados pessoais anonimizados, pedidos mantidos", clienteId);
    }

    private Cliente cliente(Long id) {
        return clientes.findById(id).filter(c -> c.getExcluidoEm() == null)
                .orElseThrow(() -> new NaoEncontradoException("Cliente não encontrado."));
    }

    private String sufixo() {
        byte[] bytes = new byte[6];
        aleatorio.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }
}
