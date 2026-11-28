package br.com.loudfeliz.servico;

import br.com.loudfeliz.dominio.Produto;
import br.com.loudfeliz.dto.ProdutoResponse;
import br.com.loudfeliz.excecao.NaoEncontradoException;
import br.com.loudfeliz.excecao.RequisicaoInvalidaException;
import br.com.loudfeliz.repositorio.ProdutoRepositorio;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
public class ImagemServico {

    public static final String PREFIXO = "/api/imagens/";
    public static final long LIMITE_BYTES = 2L * 1024 * 1024;
    private static final Pattern NOME = Pattern.compile("^produto-\\d+-[a-f0-9]{32}\\.(jpg|png|webp)$");

    private final Path pasta;
    private final ProdutoRepositorio produtos;

    public ImagemServico(@Value("${app.uploads.dir}") String pasta, ProdutoRepositorio produtos) {
        this.pasta = Path.of(pasta).toAbsolutePath().normalize();
        this.produtos = produtos;
    }

    @Transactional
    public ProdutoResponse salvar(Long produtoId, MultipartFile arquivo) {
        Produto produto = produtos.findById(produtoId).orElseThrow(() -> new NaoEncontradoException("Produto não encontrado."));
        if (arquivo == null || arquivo.isEmpty()) {
            throw new RequisicaoInvalidaException("Escolha uma imagem.");
        }
        if (arquivo.getSize() > LIMITE_BYTES) {
            throw new RequisicaoInvalidaException("A imagem passa de 2 MB.");
        }
        byte[] bytes = lerBytes(arquivo);
        String extensao = extensao(bytes);
        if (extensao == null) {
            throw new RequisicaoInvalidaException("Envie uma imagem JPG, PNG ou WebP.");
        }
        String nome = "produto-" + produto.getId() + "-" + UUID.randomUUID().toString().replace("-", "") + "." + extensao;
        gravar(nome, bytes);
        String anterior = produto.getImagemUrl();
        produto.setImagemUrl(PREFIXO + nome);
        aoConfirmar(() -> apagar(anterior));
        aoDesfazer(() -> apagar(PREFIXO + nome));
        return ProdutoResponse.de(produto);
    }

    public Optional<Resource> carregar(String nome) {
        if (nome == null || !NOME.matcher(nome).matches()) {
            return Optional.empty();
        }
        Path arquivo = pasta.resolve(nome).normalize();
        if (!arquivo.startsWith(pasta) || !Files.isRegularFile(arquivo)) {
            return Optional.empty();
        }
        return Optional.of(new FileSystemResource(arquivo));
    }

    public static MediaType tipo(String nome) {
        if (nome.endsWith(".png")) {
            return MediaType.IMAGE_PNG;
        }
        if (nome.endsWith(".webp")) {
            return MediaType.parseMediaType("image/webp");
        }
        return MediaType.IMAGE_JPEG;
    }

    static String extensao(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "png";
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "webp";
        }
        return null;
    }

    private static byte[] lerBytes(MultipartFile arquivo) {
        try {
            return arquivo.getBytes();
        } catch (IOException e) {
            throw new RequisicaoInvalidaException("Não foi possível ler a imagem enviada.");
        }
    }

    private void gravar(String nome, byte[] bytes) {
        try {
            Files.createDirectories(pasta);
            Files.write(pasta.resolve(nome), bytes, StandardOpenOption.CREATE_NEW);
        } catch (IOException e) {
            throw new UncheckedIOException("Falha ao gravar a imagem " + nome, e);
        }
    }

    private void apagar(String url) {
        if (url == null || !url.startsWith(PREFIXO)) {
            return;
        }
        carregar(url.substring(PREFIXO.length())).ifPresent(recurso -> {
            try {
                Files.deleteIfExists(((FileSystemResource) recurso).getFile().toPath());
            } catch (IOException ignorada) {
            }
        });
    }

    private static void aoConfirmar(Runnable acao) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                acao.run();
            }
        });
    }

    private static void aoDesfazer(Runnable acao) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) {
                    acao.run();
                }
            }
        });
    }
}
