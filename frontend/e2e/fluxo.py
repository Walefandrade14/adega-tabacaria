import base64
import json
import os
import random
import re
import subprocess
import sys
import time
import uuid

from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("E2E_BASE", "http://localhost:4200")
MOCK = os.environ.get("E2E_MOCK")
MINIMO_PRODUTOS = int(os.environ.get("E2E_MINIMO_PRODUTOS", "10"))
SENHA_DONO = os.environ.get("E2E_SENHA_DONO", "admin123")
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
COMPRA = {}


def cpf_valido():
    d = [random.randint(0, 9) for _ in range(9)]
    for tamanho in (9, 10):
        soma = sum(d[i] * (tamanho + 1 - i) for i in range(tamanho))
        resto = (soma * 10) % 11
        d.append(0 if resto == 10 else resto)
    return "".join(map(str, d))


def contexto(navegador, **kwargs):
    ctx = navegador.new_context(viewport={"width": 1366, "height": 900}, **kwargs)
    if MOCK:
        sys.path.insert(0, MOCK)
        from mock import Mock, viacep

        global _mock
        _mock = globals().get("_mock") or Mock()
        _mock.simulado = not os.environ.get("E2E_PIX_LOJA")
        ctx.route("http://localhost:8080/api/**", _mock.handle)
        ctx.route("https://viacep.com.br/**", viacep)
    return ctx


def entrar_como_dono(pg):
    pg.goto(BASE + "/admin")
    pg.wait_for_url("**/admin/entrar**")
    pg.fill("input[formcontrolname=usuario]", "dono")
    pg.fill("input[formcontrolname=senha]", SENHA_DONO)
    pg.click("button[type=submit]")
    pg.wait_for_url(BASE + "/admin")


def abrir_loja(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))
    entrar_como_dono(pg)
    pg.get_by_role("tab", name="Loja").click()
    linhas = pg.locator("tr[data-dia]")
    expect(linhas).to_have_count(7)
    for i in range(7):
        linhas.nth(i).locator("input[formcontrolname=abre]").fill("00:00")
        linhas.nth(i).locator("input[formcontrolname=fecha]").fill("00:00")
    expect(linhas.first.locator(".situacao")).to_have_text("Aberto 24 horas")
    pg.get_by_role("button", name="Salvar horários").click()
    expect(pg.locator(".toast")).to_contain_text("horários salvos")

    bairro = f"Bairro E2E {uuid.uuid4().hex[:6]}"
    pg.fill("form.nova-taxa input[formcontrolname=bairro]", bairro)
    pg.fill("form.nova-taxa input[formcontrolname=valor]", "9,50")
    pg.get_by_role("button", name="Adicionar bairro").click()
    taxa = pg.locator(".lista-taxas li", has_text=bairro)
    expect(taxa).to_contain_text("9,50")
    taxa.get_by_role("button", name="Remover").click()
    taxa.get_by_role("button", name="Confirmar remoção").click()
    expect(taxa).to_have_count(0)
    print("dono: loja aberta 24 h e taxa de entrega criada e removida ok")


def cliente(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))
    sufixo = uuid.uuid4().hex[:8]
    email = f"e2e-{sufixo}@teste.com"

    pg.goto(BASE + "/minha-conta")
    pg.wait_for_url("**/entrar?voltar=**")

    pg.goto(BASE + "/cadastro")
    pg.fill("input[formcontrolname=nome]", f"Cliente E2E {sufixo}")
    pg.locator("input[formcontrolname=cpf]").press_sequentially(cpf_valido())
    pg.fill("input[formcontrolname=dataNascimento]", "1994-06-15")
    pg.fill("input[formcontrolname=email]", email)
    pg.locator("input[formcontrolname=telefone]").press_sequentially("11987654321")
    pg.fill("input[formcontrolname=senha]", "segredo123")
    pg.fill("input[formcontrolname=confirmacao]", "segredo123")
    pg.click("button[type=submit]")
    expect(pg.locator(".erro-aceite")).to_be_visible()
    pg.locator("input[formcontrolname=aceiteTermos]").check()
    pg.click("button[type=submit]")
    pg.wait_for_url("**/minha-conta**")
    expect(pg.get_by_text("Conta criada!")).to_be_visible()
    expect(pg.locator("a.conta")).to_contain_text("Cliente")

    pg.locator("input[formcontrolname=cep]").press_sequentially("01001000")
    pg.wait_for_timeout(1500)
    pg.fill("input[formcontrolname=logradouro]", "Praça da Sé")
    pg.fill("input[formcontrolname=numero]", "100")
    pg.fill("input[formcontrolname=bairro]", "Centro")
    pg.fill("input[formcontrolname=cidade]", "São Paulo")
    pg.fill("input[formcontrolname=uf]", "SP")
    pg.fill("input[formcontrolname=apelido]", "Casa")
    pg.click("form.novo button[type=submit]")
    expect(pg.get_by_text("Entregamos aqui")).to_be_visible()

    pg.get_by_role("button", name="Sair").click()
    pg.wait_for_url(BASE + "/")
    expect(pg.locator("a.conta")).to_contain_text("Entrar")

    pg.goto(BASE + "/entrar")
    pg.fill("input[formcontrolname=email]", email)
    pg.fill("input[formcontrolname=senha]", "errada")
    pg.click("button[type=submit]")
    expect(pg.locator(".alerta.erro")).to_be_visible()
    pg.fill("input[formcontrolname=senha]", "segredo123")
    pg.click("button[type=submit]")
    pg.wait_for_url("**/minha-conta")
    expect(pg.get_by_text(email)).to_be_visible()
    expect(pg.get_by_text("Praça da Sé, 100")).to_be_visible()
    guardado = pg.evaluate("localStorage.getItem('loudfeliz.sessao')") or ""
    assert "token" not in guardado and "ey" not in guardado, guardado
    assert "loudfeliz_token" not in pg.evaluate("document.cookie")
    sessao = [c for c in pg.context.cookies() if c["name"] == "loudfeliz_token"]
    assert sessao and sessao[0]["httpOnly"], sessao
    print("cliente: cadastro, endereço, logout e login ok (sessão em cookie HttpOnly)")

    pg.goto(BASE + "/produtos")
    card = pg.locator("app-produto-card").filter(has=pg.get_by_role("button", name="Adicionar")).first
    produto = card.locator("h3").inner_text().strip()
    card.get_by_role("button", name="Adicionar").click()
    expect(pg.locator(".sacola .contador")).to_have_text("1")
    pg.reload()
    expect(pg.locator(".sacola .contador")).to_have_text("1")
    pg.locator("a.sacola").click()
    pg.wait_for_url("**/carrinho")
    expect(pg.locator(".item", has_text=produto)).to_be_visible()
    pg.locator(".opcao", has_text="Retirar na loja").click()
    finalizar = pg.get_by_role("button", name="Ir para o pagamento")
    expect(finalizar).to_be_enabled(timeout=15000)
    finalizar.click()
    pg.wait_for_url(re.compile(r".*/pedidos/\d+$"))
    expect(pg.locator("[data-status]")).to_have_text("Aguardando pagamento")
    expect(pg.get_by_text(re.compile(r"cancelado sozinho"))).to_be_visible()
    pg.locator(".formas .opcao", has_text="Pix").click()
    pg.get_by_role("button", name=re.compile(r"^Pagar")).click()
    expect(pg.locator("code.pix")).to_be_visible()
    ja_paguei = pg.get_by_role("button", name="Já paguei")
    aguardando = pg.locator("[data-aguardando-pix]")
    expect(ja_paguei.or_(aguardando)).to_be_visible()
    if ja_paguei.is_visible():
        ja_paguei.click()
        status_esperado = "Pago"
    else:
        expect(pg.get_by_role("button", name="Simular cartão recusado (teste)")).to_have_count(0)
        COMPRA["pix_pela_loja"] = True
        status_esperado = "Aguardando Pix"
    expect(pg.locator("[data-status]")).to_have_text(status_esperado)
    expect(pg.locator(".sacola .contador")).to_have_count(0)
    COMPRA["cliente"] = f"Cliente E2E {sufixo}"
    COMPRA["email"] = email
    pg.goto(BASE + "/pedidos")
    expect(pg.locator(".linha-pedido").first).to_contain_text(status_esperado)
    print(f"cliente: carrinho, retirada, pedido, Pix ({status_esperado}) e Meus pedidos ok")

    pg.goto(BASE + "/minha-conta")
    pg.get_by_role("button", name="Editar dados").click()
    pg.fill("input[formcontrolname=nome]", f"Cliente E2E {sufixo} Silva")
    pg.get_by_role("button", name="Salvar", exact=True).click()
    expect(pg.get_by_text("Dados atualizados.")).to_be_visible()
    expect(pg.locator(".dados h2")).to_have_text(f"Cliente E2E {sufixo} Silva")
    pg.get_by_role("button", name="Editar Casa").click()
    pg.fill("form.novo input[formcontrolname=numero]", "101")
    pg.get_by_role("button", name="Salvar alterações").click()
    expect(pg.get_by_text("Praça da Sé, 101")).to_be_visible()
    pg.get_by_role("button", name="Trocar senha").click()
    pg.fill("input[formcontrolname=senhaAtual]", "errada1")
    pg.fill("input[formcontrolname=novaSenha]", "novasenha1")
    pg.fill("input[formcontrolname=confirmacao]", "novasenha1")
    pg.locator("form.mini-form button[type=submit]").click()
    expect(pg.locator(".aviso-dados")).to_contain_text("senha atual")
    pg.fill("input[formcontrolname=senhaAtual]", "segredo123")
    pg.locator("form.mini-form button[type=submit]").click()
    expect(pg.locator(".aviso-dados")).to_contain_text("Senha trocada")
    pg.reload()
    expect(pg.locator(".dados h2")).to_have_text(f"Cliente E2E {sufixo} Silva")
    COMPRA["senha"] = "novasenha1"
    print("cliente: editar dados, editar endereço e trocar senha ok")


def dono(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))
    nome = f"Gin E2E {uuid.uuid4().hex[:6]}"
    categoria = f"Categoria E2E {uuid.uuid4().hex[:6]}"

    entrar_como_dono(pg)
    expect(pg.locator(".tabela tbody tr").nth(MINIMO_PRODUTOS - 1)).to_be_visible()

    pg.get_by_role("button", name="Novo produto").click()
    modal = pg.locator("app-produto-formulario")
    modal.locator("input[formcontrolname=nome]").fill(nome)
    modal.locator("select[formcontrolname=categoriaId]").select_option(label="Bebidas")
    modal.locator("input[formcontrolname=preco]").fill("129.90")
    modal.locator("input[formcontrolname=estoqueQuantidade]").fill("6")
    modal.locator("input[formcontrolname=restritoMaiorIdade]").check()
    modal.get_by_role("button", name="Cadastrar produto").click()
    expect(modal).to_have_count(0)
    linha = pg.locator(".tabela tbody tr", has_text=nome)
    expect(linha).to_be_visible()
    linha.get_by_role("button", name=f"Somar 1 a {nome}").click()
    expect(linha.locator(".estoque span")).to_have_text("7")

    linha.get_by_role("button", name="Editar").click()
    modal.locator("input[formcontrolname=preco]").fill("119.90")
    modal.get_by_role("button", name="Salvar alterações").click()
    expect(linha).to_contain_text("119,90")

    pg.get_by_role("tab", name="Categorias").click()
    pg.fill("form.nova input", categoria)
    pg.get_by_role("button", name="Adicionar").click()
    expect(pg.locator(".lista-categorias li", has_text=categoria)).to_be_visible()
    bebidas = pg.locator(".lista-categorias li", has_text="Bebidas")
    bebidas.get_by_role("button", name="Excluir").click()
    bebidas.get_by_role("button", name="Confirmar exclusão").click()
    expect(pg.locator(".alerta.erro")).to_contain_text("tem produtos cadastrados")

    pg.get_by_role("tab", name="Pedidos").click()
    pedido = pg.locator(".tabela tbody tr", has_text=COMPRA["cliente"])
    expect(pedido).to_be_visible()
    if COMPRA.get("pix_pela_loja"):
        expect(pedido.locator("[data-status]")).to_have_text("Aguardando Pix")
        pedido.get_by_role("button", name="Confirmar Pix").click()
    expect(pedido.locator("[data-status]")).to_have_text("Pago")
    pedido.get_by_role("button", name="Em separação").click()
    expect(pedido.locator("[data-status]")).to_have_text("Em separação")
    pedido.get_by_role("button", name="Concluído").click()
    expect(pg.locator(".toast")).to_contain_text("Concluído")
    pg.locator("select.filtro").select_option("todos")
    expect(pedido.locator("[data-status]")).to_have_text("Concluído")

    pg.get_by_role("tab", name="Resumo").click()
    expect(pg.locator(".kpis .numero")).to_have_count(4)
    expect(pg.locator(".kpis")).to_contain_text("Faturamento")
    expect(pg.get_by_role("heading", name="Mais vendidos")).to_be_visible()
    pg.get_by_role("button", name="30 dias").click()
    expect(pg.locator(".colunas .coluna")).to_have_count(30)

    pg.get_by_role("tab", name="Equipe").click()
    usuario = f"caixa{uuid.uuid4().hex[:6]}"
    equipe = pg.locator("app-painel-equipe")
    equipe.locator("input[formcontrolname=nome]").fill("Caixa E2E")
    equipe.locator("input[formcontrolname=cpf]").press_sequentially(cpf_valido())
    equipe.locator("input[formcontrolname=usuario]").fill(usuario)
    equipe.locator("input[formcontrolname=senha]").fill("caixa123")
    equipe.get_by_role("button", name="Cadastrar funcionário").click()
    funcionario = equipe.locator(".lista-equipe li", has_text=usuario)
    expect(funcionario).to_contain_text("Caixa")
    funcionario.get_by_role("button", name="Desativar").click()
    expect(funcionario).to_contain_text("desativado")

    vitrine = contexto(navegador).new_page()
    vitrine.goto(BASE + "/produtos")
    expect(vitrine.get_by_text(nome)).to_be_visible()
    expect(vitrine.get_by_text("exibindo dados de exemplo")).to_have_count(0)
    COMPRA["produto"] = nome
    print("dono: login, produto, estoque, edição, categoria, pedidos, resumo, equipe e vitrine ok")


def entrar_no_painel(pg, usuario, senha):
    pg.goto(BASE + "/admin/entrar")
    pg.fill("input[formcontrolname=usuario]", usuario)
    pg.fill("input[formcontrolname=senha]", senha)
    pg.click("button[type=submit]")
    pg.wait_for_url(BASE + "/admin")


def operacao(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))
    sufixo = uuid.uuid4().hex[:6]
    entrar_como_dono(pg)

    pg.get_by_role("tab", name="Fornecedores").click()
    fornecedores = pg.locator("app-painel-fornecedores")
    razao = f"Distribuidora E2E {sufixo}"
    fornecedores.locator("input[formcontrolname=razaoSocial]").fill(razao)
    fornecedores.locator("input[formcontrolname=cnpj]").press_sequentially("".join(str(random.randint(0, 9)) for _ in range(14)))
    fornecedores.get_by_role("button", name="Cadastrar fornecedor").click()
    expect(fornecedores.locator(".lista-fornecedores li", has_text=razao)).to_be_visible()

    pg.get_by_role("tab", name="Produtos").click()
    linha = pg.locator(".tabela tbody tr", has_text=COMPRA["produto"])
    linha.get_by_role("button", name="Editar").click()
    modal = pg.locator("app-produto-formulario")
    modal.locator("select[formcontrolname=fornecedorId]").select_option(label=razao)
    modal.locator("input[data-foto]").set_input_files(files=[{"name": "nota.txt", "mimeType": "text/plain", "buffer": b"texto"}])
    expect(modal.locator(".erro-foto")).to_contain_text("JPG, PNG ou WebP")
    modal.locator("input[data-foto]").set_input_files(files=[{"name": "gin.png", "mimeType": "image/png", "buffer": PNG}])
    expect(modal.locator(".foto img")).to_have_attribute("src", re.compile(r"^blob:"))
    modal.get_by_role("button", name="Salvar alterações").click()
    expect(modal).to_have_count(0)
    expect(linha.locator("img")).to_have_attribute("src", re.compile(r"/api/imagens/produto-\d+-[a-f0-9]{32}\.png$"))
    linha.get_by_role("button", name="Editar").click()
    expect(modal.locator("select[formcontrolname=fornecedorId] option:checked")).to_have_text(razao)
    modal.get_by_role("button", name="Fechar").click()

    pg.get_by_role("tab", name="Combos").click()
    combos = pg.locator("app-painel-combos")
    combo = f"Kit E2E {sufixo}"
    combos.get_by_role("button", name="Novo combo").click()
    combos.locator("input[formcontrolname=nome]").fill(combo)
    combos.locator("input[formcontrolname=valor]").fill("10")
    combos.locator("select[formcontrolname=produtoId]").first.select_option(label=COMPRA["produto"])
    combos.locator("select[formcontrolname=produtoId]").nth(1).select_option(index=1)
    combos.get_by_role("button", name="Salvar combo").click()
    item = combos.locator(".lista-combos li", has_text=combo)
    expect(item).to_contain_text("10")
    item.get_by_role("button", name="Desativar").click()
    expect(item).to_contain_text("desativado")

    pg.get_by_role("tab", name="Equipe").click()
    equipe = pg.locator("app-painel-equipe")
    usuario = f"entrega{sufixo}"
    equipe.locator("input[formcontrolname=nome]").fill(f"Entregador E2E {sufixo}")
    equipe.locator("input[formcontrolname=cpf]").press_sequentially(cpf_valido())
    equipe.locator("input[formcontrolname=usuario]").fill(usuario)
    equipe.locator("input[formcontrolname=senha]").fill("moto1234")
    equipe.locator("select[formcontrolname=cargo]").select_option("ENTREGADOR")
    equipe.get_by_role("button", name="Cadastrar funcionário").click()
    expect(equipe.locator(".lista-equipe li", has_text=usuario)).to_contain_text("Entregador")
    print("dono: fornecedor e foto no produto, combo e entregador ok")

    cli = contexto(navegador).new_page()
    cli.on("pageerror", lambda e: erros.append(str(e)))
    cli.goto(BASE + "/entrar")
    cli.fill("input[formcontrolname=email]", COMPRA["email"])
    cli.fill("input[formcontrolname=senha]", COMPRA["senha"])
    cli.click("button[type=submit]")
    cli.wait_for_url("**/minha-conta")
    cli.goto(BASE + "/produtos")
    card = cli.locator("app-produto-card", has_text=COMPRA["produto"])
    foto = card.locator("img")
    expect(foto).to_have_attribute("src", re.compile(r"/api/imagens/"))
    foto.scroll_into_view_if_needed()
    cli.wait_for_function("img => img.complete && img.naturalWidth > 0", arg=foto.element_handle())
    card.get_by_role("button", name="Adicionar").click()
    expect(cli.locator(".sacola .contador")).to_have_text("1")
    cli.locator("a.sacola").click()
    cli.wait_for_url("**/carrinho")
    cli.locator(".entrega .opcao", has_text="Entrega").click()
    finalizar = cli.get_by_role("button", name="Ir para o pagamento")
    expect(finalizar).to_be_enabled(timeout=15000)
    finalizar.click()
    cli.wait_for_url(re.compile(r".*/pedidos/\d+$"))
    pedido_id = re.search(r"/pedidos/(\d+)$", cli.url).group(1)
    cli.locator(".formas .opcao", has_text="Dinheiro").click()
    cli.get_by_role("button", name=re.compile(r"^Pagar")).click()
    expect(cli.locator("[data-status]")).to_have_text("Pago")
    print(f"cliente: pedido de entrega #{pedido_id} pago em dinheiro ok")

    pg.get_by_role("tab", name="Pedidos").click()
    pg.get_by_role("button", name="Atualizar").click()
    pedido = pg.locator(".tabela tbody tr").filter(has=pg.locator("strong", has_text=re.compile(rf"^#{pedido_id}$")))
    expect(pedido.locator("[data-status]")).to_have_text("Pago")
    pedido.locator("select[data-entregador]").select_option(label=f"Entregador E2E {sufixo}")
    expect(pg.locator(".toast")).to_contain_text(f"Entregador E2E {sufixo}")
    pedido.get_by_role("button", name="Em separação").click()
    expect(pedido.locator("[data-status]")).to_have_text("Em separação")

    moto = contexto(navegador).new_page()
    moto.on("pageerror", lambda e: erros.append(str(e)))
    entrar_no_painel(moto, usuario, "moto1234")
    expect(moto.get_by_role("tab", name="Minhas entregas")).to_be_visible()
    expect(moto.get_by_role("tab", name="Produtos")).to_have_count(0)
    entrega = moto.locator(".tabela tbody tr").filter(has=moto.locator("strong", has_text=re.compile(rf"^#{pedido_id}$")))
    expect(entrega).to_contain_text("Praça da Sé")
    expect(moto.locator("select[data-entregador]")).to_have_count(0)
    entrega.get_by_role("button", name="Saiu para entrega").click()
    expect(entrega.locator("[data-status]")).to_have_text("Saiu para entrega")
    entrega.get_by_role("button", name="Concluído").click()
    expect(moto.locator(".toast")).to_contain_text("Concluído")
    moto.get_by_role("button", name="Minha senha").click()
    janela = moto.locator("app-painel-senha")
    janela.locator("input[formcontrolname=senhaAtual]").fill("moto1234")
    janela.locator("input[formcontrolname=novaSenha]").fill("moto5678")
    janela.locator("input[formcontrolname=confirmacao]").fill("moto5678")
    janela.get_by_role("button", name="Trocar senha").click()
    expect(moto.locator(".toast")).to_contain_text("Senha trocada")
    moto.reload()
    expect(moto.get_by_role("tab", name="Minhas entregas")).to_be_visible()
    print("entregador: só vê a entrega dele, leva, conclui e troca a própria senha ok")

    pg.get_by_role("tab", name="Balcão").click()
    balcao = pg.locator("app-painel-balcao")
    balcao.locator(".produto-balcao").filter(has_not=pg.locator(".selo-mini")).first.click()
    expect(balcao.locator(".linhas li")).to_have_count(1)
    expect(balcao.locator(".totais .total")).to_be_visible()
    balcao.get_by_role("button", name="Finalizar venda").click()
    expect(pg.locator(".toast")).to_contain_text("concluída")
    expect(balcao.locator(".linhas li")).to_have_count(0)
    print("balcão: venda em dinheiro sem cadastro ok")


def log_da_api():
    comando = os.environ.get("E2E_LOG_CMD")
    if comando:
        return subprocess.run(comando, shell=True, capture_output=True, text=True).stdout
    arquivo = os.environ.get("E2E_LOG_API")
    if arquivo and os.path.exists(arquivo):
        with open(arquivo, encoding="utf-8", errors="replace") as f:
            return f.read()
    return None


def link_de_redefinicao(antes):
    for _ in range(20):
        log = log_da_api()
        if log is None:
            return None
        links = re.findall(r"Link de redefinição para \S+: \S+(/redefinir-senha\?token=[A-Za-z0-9_-]+)", log)
        novos = [l for l in links if l not in antes]
        if novos:
            return novos[-1]
        time.sleep(0.5)
    raise AssertionError("o link de redefinição não apareceu no log da API")


def recuperar_senha(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))

    pg.goto(BASE + "/redefinir-senha?token=token-que-nao-existe")
    expect(pg).to_have_url(BASE + "/redefinir-senha")
    pg.fill("input[formcontrolname=novaSenha]", "qualquer1")
    pg.fill("input[formcontrolname=confirmacao]", "qualquer1")
    pg.get_by_role("button", name="Salvar nova senha").click()
    expect(pg.locator("[data-link-invalido]")).to_contain_text("inválido ou já expirou")

    log = log_da_api()
    antes = set(re.findall(r"/redefinir-senha\?token=[A-Za-z0-9_-]+", log or ""))
    pg.goto(BASE + "/entrar")
    pg.get_by_role("link", name="Esqueci minha senha").click()
    pg.wait_for_url("**/esqueci-senha")
    pg.fill("input[formcontrolname=email]", COMPRA["email"])
    pg.get_by_role("button", name="Enviar link").click()
    expect(pg.locator("[data-link-enviado]")).to_contain_text(COMPRA["email"])

    caminho = link_de_redefinicao(antes)
    if caminho is None:
        print("recuperação de senha: link inválido e pedido ok (sem log da API para seguir o link)")
        return
    pg.goto(BASE + caminho)
    expect(pg).to_have_url(BASE + "/redefinir-senha")
    pg.fill("input[formcontrolname=novaSenha]", "recuperada1")
    pg.fill("input[formcontrolname=confirmacao]", "recuperada2")
    pg.get_by_role("button", name="Salvar nova senha").click()
    expect(pg.get_by_text("As senhas não são iguais.")).to_be_visible()
    pg.fill("input[formcontrolname=confirmacao]", "recuperada1")
    pg.get_by_role("button", name="Salvar nova senha").click()
    pg.wait_for_url("**/entrar?redefinida=1")
    expect(pg.locator("[data-senha-redefinida]")).to_be_visible()
    pg.fill("input[formcontrolname=email]", COMPRA["email"])
    pg.fill("input[formcontrolname=senha]", COMPRA["senha"])
    pg.click("button[type=submit]")
    expect(pg.locator(".alerta.erro")).to_be_visible()
    pg.fill("input[formcontrolname=senha]", "recuperada1")
    pg.click("button[type=submit]")
    pg.wait_for_url("**/minha-conta")
    COMPRA["senha"] = "recuperada1"

    pg.goto(BASE + caminho)
    pg.fill("input[formcontrolname=novaSenha]", "outra1234")
    pg.fill("input[formcontrolname=confirmacao]", "outra1234")
    pg.get_by_role("button", name="Salvar nova senha").click()
    expect(pg.locator("[data-link-invalido]")).to_be_visible()
    print("recuperação de senha: pedido, link do e-mail, senha nova, login e link de uso único ok")


def cadastro_sem_cpf(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))
    sufixo = uuid.uuid4().hex[:8]
    pg.goto(BASE + "/cadastro")
    pg.fill("input[formcontrolname=nome]", f"Sem CPF {sufixo}")
    pg.fill("input[formcontrolname=dataNascimento]", "1991-03-20")
    email = f"semcpf-{sufixo}@teste.com"
    pg.fill("input[formcontrolname=email]", email)
    pg.fill("input[formcontrolname=senha]", "segredo123")
    pg.fill("input[formcontrolname=confirmacao]", "segredo123")
    pg.locator("input[formcontrolname=aceiteTermos]").check()
    pg.click("button[type=submit]")
    pg.wait_for_url("**/minha-conta**")
    expect(pg.locator(".sem-cpf")).to_contain_text("Não informado")
    pg.locator(".sem-cpf").get_by_role("button", name="cadastrar").click()
    cpf = cpf_valido()
    pg.locator("form.mini-form input[formcontrolname=cpf]").press_sequentially(cpf)
    pg.get_by_role("button", name="Salvar", exact=True).click()
    expect(pg.get_by_text("Dados atualizados.")).to_be_visible()
    expect(pg.locator("dl")).to_contain_text(f"***.{cpf[3:6]}.{cpf[6:9]}-**")
    print("cadastro sem CPF e CPF informado depois ok")

    privacidade = pg.locator("app-privacidade-conta")
    with pg.expect_download() as baixa:
        privacidade.get_by_role("button", name="Baixar meus dados").click()
    arquivo = baixa.value
    assert arquivo.suggested_filename == "meus-dados-loudfeliz.json", arquivo.suggested_filename
    with open(arquivo.path(), encoding="utf-8") as f:
        dados = json.load(f)
    assert dados["titular"]["email"] == email and dados["titular"]["cpf"] == cpf, dados["titular"]
    assert dados["titular"]["termosAceitosEm"], dados["titular"]

    privacidade.get_by_role("button", name="Excluir minha conta").click()
    privacidade.locator("input[formcontrolname=senha]").fill("errada1")
    excluir = privacidade.get_by_role("button", name="Excluir definitivamente")
    expect(excluir).to_be_disabled()
    privacidade.locator("input[formcontrolname=entendi]").check()
    excluir.click()
    expect(privacidade.locator(".alerta.erro")).to_contain_text("A senha não confere")
    privacidade.locator("input[formcontrolname=senha]").fill("segredo123")
    excluir.click()
    pg.wait_for_url(BASE + "/")
    expect(pg.locator(".aviso-global")).to_contain_text("conta foi excluída")
    expect(pg.locator("a.conta")).to_contain_text("Entrar")
    pg.goto(BASE + "/entrar")
    pg.fill("input[formcontrolname=email]", email)
    pg.fill("input[formcontrolname=senha]", "segredo123")
    pg.click("button[type=submit]")
    expect(pg.locator(".alerta.erro")).to_be_visible()
    pg.goto(BASE + "/privacidade")
    expect(pg.get_by_role("heading", name="Política de Privacidade")).to_be_visible()
    expect(pg.locator("footer").get_by_role("link", name="Privacidade")).to_be_visible()
    print("LGPD: aceite no cadastro, baixar meus dados, excluir conta e política de privacidade ok")


def tratamento_de_erros(navegador, erros):
    pg = contexto(navegador).new_page()
    pg.on("pageerror", lambda e: erros.append(str(e)))

    pg.goto(BASE + "/rota-que-nao-existe")
    expect(pg.get_by_role("heading", name="Página não encontrada")).to_be_visible()
    expect(pg).to_have_title(re.compile("Página não encontrada"))
    expect(pg.get_by_text("/rota-que-nao-existe")).to_be_visible()

    invalida = json.dumps({"token": "token-invalido", "tipo": "Bearer", "expiraEm": "2099-01-01T00:00:00Z",
                           "nome": "Sessão Antiga", "perfil": "CLIENTE"})
    pg.evaluate("s => localStorage.setItem('loudfeliz.sessao', s)", invalida)
    pg.goto(BASE + "/minha-conta")
    pg.wait_for_url("**/entrar?voltar=**")
    assert "minha-conta" in pg.url, pg.url
    expect(pg.locator(".aviso-global")).to_contain_text("Sua sessão expirou")
    assert pg.evaluate("localStorage.getItem('loudfeliz.sessao')") is None

    pg.evaluate("s => localStorage.setItem('loudfeliz.sessao', s)", invalida)
    pg.goto(BASE + "/produtos")
    expect(pg.locator(".aviso-global")).to_contain_text("Sua sessão expirou")
    expect(pg.locator("app-produto-card").first).to_be_visible()
    expect(pg.get_by_text("exibindo dados de exemplo")).to_have_count(0)
    pg.get_by_role("button", name="Fechar aviso").click()
    expect(pg.locator(".aviso-global")).to_have_count(0)
    print("erros: 404, sessão inválida na área restrita e na vitrine ok")


def main():
    erros = []
    with sync_playwright() as pw:
        navegador = pw.chromium.launch()
        try:
            abrir_loja(navegador, erros)
            cliente(navegador, erros)
            dono(navegador, erros)
            operacao(navegador, erros)
            recuperar_senha(navegador, erros)
            cadastro_sem_cpf(navegador, erros)
            tratamento_de_erros(navegador, erros)
        except Exception as e:
            mensagem = str(e).replace("%", "%25").replace("\n", "%0A")
            print(f"::error title=E2E::{mensagem[:3500]}")
            raise
        finally:
            navegador.close()
    if erros:
        print("::error title=Erros de JavaScript::" + " | ".join(erros)[:3000])
        sys.exit(1)
    print("E2E OK")


if __name__ == "__main__":
    main()
