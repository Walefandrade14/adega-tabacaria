package br.com.loudfeliz.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record MeusDadosResponse(
        LocalDateTime geradoEm,
        String controlador,
        String observacao,
        Titular titular,
        List<EnderecoExportado> enderecos,
        List<PedidoResponse> pedidos) {

    public record Titular(Long id, String nome, String email, String cpf, LocalDate dataNascimento, String telefone,
            LocalDateTime criadoEm, LocalDateTime senhaAlteradaEm, LocalDateTime termosAceitosEm) {
    }

    public record EnderecoExportado(Long id, String apelido, String logradouro, String numero, String complemento, String bairro,
            String cidade, String uf, String cep, boolean principal, boolean arquivado) {
    }
}
