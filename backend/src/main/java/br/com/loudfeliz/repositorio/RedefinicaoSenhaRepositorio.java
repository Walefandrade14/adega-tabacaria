package br.com.loudfeliz.repositorio;

import br.com.loudfeliz.dominio.RedefinicaoSenha;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RedefinicaoSenhaRepositorio extends JpaRepository<RedefinicaoSenha, Long> {

    @Query("select r from RedefinicaoSenha r join fetch r.cliente where r.tokenHash = :hash")
    Optional<RedefinicaoSenha> buscarPorHash(@Param("hash") String hash);

    long countByClienteIdAndCriadoEmAfter(Long clienteId, LocalDateTime desde);

    @Modifying
    @Query("update RedefinicaoSenha r set r.usadoEm = :agora where r.cliente.id = :clienteId and r.usadoEm is null")
    int invalidarAbertas(@Param("clienteId") Long clienteId, @Param("agora") LocalDateTime agora);

    @Modifying
    @Query("delete from RedefinicaoSenha r where r.expiraEm < :limite")
    int apagarVencidas(@Param("limite") LocalDateTime limite);
}
