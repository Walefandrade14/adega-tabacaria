package br.com.loudfeliz.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ExcluirContaRequest(@NotBlank @Size(max = 72) String senha) {
}
