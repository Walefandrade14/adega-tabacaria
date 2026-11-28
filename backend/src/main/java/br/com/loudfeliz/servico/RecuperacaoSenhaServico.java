package br.com.loudfeliz.servico;

import br.com.loudfeliz.dominio.Cliente;
import br.com.loudfeliz.dominio.Fuso;
import br.com.loudfeliz.dominio.RedefinicaoSenha;
import br.com.loudfeliz.excecao.RequisicaoInvalidaException;
import br.com.loudfeliz.repositorio.ClienteRepositorio;
import br.com.loudfeliz.repositorio.RedefinicaoSenhaRepositorio;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
public class RecuperacaoSenhaServico {

    static final Duration VALIDADE = Duration.ofMinutes(30);
    static final int MAXIMO_POR_HORA = 3;
    private static final String LINK_INVALIDO = "O link de redefinição é inválido ou já expirou. Peça um novo.";

    private final SecureRandom aleatorio = new SecureRandom();
    private final ClienteRepositorio clientes;
    private final RedefinicaoSenhaRepositorio redefinicoes;
    private final PasswordEncoder encoder;
    private final TentativasLogin tentativas;
    private final EnvioDeEmail email;
    private final String site;

    public RecuperacaoSenhaServico(ClienteRepositorio clientes, RedefinicaoSenhaRepositorio redefinicoes, PasswordEncoder encoder,
                                   TentativasLogin tentativas, EnvioDeEmail email, @Value("${app.site.url}") String site) {
        this.clientes = clientes;
        this.redefinicoes = redefinicoes;
        this.encoder = encoder;
        this.tentativas = tentativas;
        this.email = email;
        this.site = site.replaceAll("/+$", "");
    }

    @Transactional
    public void solicitar(String enderecoEmail) {
        LocalDateTime agora = Fuso.agora().truncatedTo(ChronoUnit.SECONDS);
        redefinicoes.apagarVencidas(agora.minusDays(1));
        Cliente cliente = clientes.findByEmailIgnoreCase(enderecoEmail.trim()).orElse(null);
        if (cliente == null || redefinicoes.countByClienteIdAndCriadoEmAfter(cliente.getId(), agora.minusHours(1)) >= MAXIMO_POR_HORA) {
            return;
        }
        redefinicoes.invalidarAbertas(cliente.getId(), agora);
        byte[] bruto = new byte[32];
        aleatorio.nextBytes(bruto);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bruto);
        RedefinicaoSenha redefinicao = new RedefinicaoSenha();
        redefinicao.setCliente(cliente);
        redefinicao.setTokenHash(hash(token));
        redefinicao.setCriadoEm(agora);
        redefinicao.setExpiraEm(agora.plus(VALIDADE));
        redefinicoes.save(redefinicao);
        String para = cliente.getEmail();
        String nome = cliente.getNome();
        String link = site + "/redefinir-senha?token=" + token;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                email.redefinicaoDeSenha(para, nome, link);
            }
        });
    }

    @Transactional
    public void redefinir(String token, String novaSenha) {
        if (token == null || token.isBlank() || token.length() > 100) {
            throw new RequisicaoInvalidaException(LINK_INVALIDO);
        }
        LocalDateTime agora = Fuso.agora().truncatedTo(ChronoUnit.SECONDS);
        RedefinicaoSenha redefinicao = redefinicoes.buscarPorHash(hash(token.trim()))
                .filter(r -> r.getUsadoEm() == null && r.getExpiraEm().isAfter(agora))
                .orElseThrow(() -> new RequisicaoInvalidaException(LINK_INVALIDO));
        Cliente cliente = redefinicao.getCliente();
        cliente.setSenhaHash(encoder.encode(novaSenha));
        LocalDateTime versao = agora.equals(cliente.getSenhaAlteradaEm()) ? agora.plusSeconds(1) : agora;
        cliente.setSenhaAlteradaEm(versao);
        redefinicoes.invalidarAbertas(cliente.getId(), agora);
        tentativas.sucesso("cliente:" + cliente.getEmail().toLowerCase(Locale.ROOT));
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
