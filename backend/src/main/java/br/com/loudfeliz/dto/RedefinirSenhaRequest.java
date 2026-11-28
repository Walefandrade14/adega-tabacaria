package br.com.loudfeliz.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RedefinirSenhaRequest(
        @NotBlank @Size(max = 100) String token,
        @NotBlank @Size(min = 6, max = 72) String novaSenha) {
}
