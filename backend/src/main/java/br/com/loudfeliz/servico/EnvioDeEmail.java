package br.com.loudfeliz.servico;

import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
public class EnvioDeEmail {

    private static final Logger log = LoggerFactory.getLogger(EnvioDeEmail.class);

    private final ObjectProvider<JavaMailSender> remetentes;
    private final String servidor;
    private final String remetente;

    public EnvioDeEmail(ObjectProvider<JavaMailSender> remetentes,
                        @Value("${spring.mail.host:}") String servidor,
                        @Value("${app.mail.remetente:}") String remetente) {
        this.remetentes = remetentes;
        this.servidor = servidor;
        this.remetente = remetente;
    }

    public boolean configurado() {
        return !servidor.isBlank() && remetentes.getIfAvailable() != null;
    }

    public void redefinicaoDeSenha(String para, String nome, String link) {
        String texto = """
                Olá, %s!

                Recebemos um pedido para trocar a senha da sua conta na Adega & Tabacaria LouD Feliz no Simples.
                Para criar uma senha nova, abra o link abaixo (ele vale por 30 minutos e só funciona uma vez):

                %s

                Se não foi você, ignore este e-mail: sua senha continua a mesma.
                """.formatted(primeiroNome(nome), link);
        enviar(para, "Redefinição de senha - LouD Feliz no Simples", texto, link);
    }

    private void enviar(String para, String assunto, String texto, String link) {
        if (!configurado()) {
            log.warn("E-mail não configurado (MAIL_HOST vazio). Link de redefinição para {}: {}", mascarar(para), link);
            return;
        }
        JavaMailSender envio = remetentes.getObject();
        CompletableFuture.runAsync(() -> {
            try {
                SimpleMailMessage mensagem = new SimpleMailMessage();
                if (!remetente.isBlank()) {
                    mensagem.setFrom(remetente);
                }
                mensagem.setTo(para);
                mensagem.setSubject(assunto);
                mensagem.setText(texto);
                envio.send(mensagem);
                log.info("E-mail de redefinição enviado para {}", mascarar(para));
            } catch (RuntimeException e) {
                log.error("Falha ao enviar e-mail para {}: {}", mascarar(para), e.getMessage());
            }
        });
    }

    static String mascarar(String email) {
        int arroba = email.indexOf('@');
        if (arroba <= 1) {
            return "***" + (arroba >= 0 ? email.substring(arroba) : "");
        }
        return email.charAt(0) + "***" + email.substring(arroba);
    }

    private static String primeiroNome(String nome) {
        String limpo = nome == null ? "" : nome.trim();
        return limpo.isEmpty() ? "cliente" : limpo.split("\\s+")[0];
    }
}
