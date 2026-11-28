package br.com.loudfeliz.web;

import br.com.loudfeliz.excecao.NaoEncontradoException;
import br.com.loudfeliz.servico.ImagemServico;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "1. Catálogo e loja (público)")
@RestController
public class ImagemController {

    private final ImagemServico imagens;

    public ImagemController(ImagemServico imagens) {
        this.imagens = imagens;
    }

    @Operation(summary = "Foto de produto enviada pelo painel")
    @GetMapping("/api/imagens/{arquivo}")
    public ResponseEntity<Resource> imagem(@PathVariable String arquivo) {
        Resource recurso = imagens.carregar(arquivo).orElseThrow(() -> new NaoEncontradoException("Imagem não encontrada."));
        return ResponseEntity.ok()
                .contentType(ImagemServico.tipo(arquivo))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic().immutable())
                .body(recurso);
    }
}
