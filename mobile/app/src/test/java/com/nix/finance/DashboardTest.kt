package com.nix.finance

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w390dp-h844dp")
class DashboardTest {
    @get:Rule val ui = createComposeRule()

    @Test fun demoSupportsBrowsingAndEditingWithoutLogin() {
        ui.setContent { NixApp() }
        ui.onNodeWithText("Explorar demonstração").performClick()
        ui.onNodeWithText("Saldo do mês").assertIsDisplayed()
        ui.onNodeWithText("Ocultar").performClick()
        ui.onNodeWithText("Mostrar").assertExists().performClick()
        ui.onNodeWithText("Pendentes").performClick()
        ui.onNodeWithText("Academia").performClick()
        ui.onNodeWithText("Academia").performTextReplacement("Pilates")
        ui.onNodeWithText("Salvar lançamento").performScrollTo().performClick()
        ui.onNodeWithText("Pilates").assertExists()
        ui.onNodeWithContentDescription("Próximo mês").performClick()
        ui.onNodeWithText("Nenhum lançamento neste mês").assertExists()
        ui.onNodeWithText("Sair").performClick()
        ui.onNodeWithText("Explorar demonstração").assertExists()
    }

    @Test fun demoCreatesPendingExpenseAndConfirmsDeletion() {
        ui.setContent { NixApp() }
        ui.onNodeWithText("Explorar demonstração").performClick()
        ui.onNodeWithText("Novo lançamento").performClick()
        ui.onNodeWithText("Valor (R$)").performTextInput("12,30")
        ui.onNodeWithText("Descrição").performTextInput("Padaria")
        ui.onNodeWithText("Categoria").performClick()
        ui.onNodeWithText("Alimentação").performClick()
        ui.onNodeWithText("Forma de pagamento").performClick()
        ui.onNodeWithText("Pix").performClick()
        ui.onNodeWithText("Salvar lançamento").performScrollTo().performClick()
        ui.onNodeWithText("Pendentes").performClick()
        ui.onNodeWithText("Padaria").performClick()
        ui.onNodeWithText("Excluir lançamento").performScrollTo().performClick()
        ui.onNodeWithText("Cancelar").performClick()
        ui.onNodeWithText("Excluir lançamento").performClick()
        ui.onNodeWithText("Excluir").performClick()
        ui.onNodeWithText("Saldo do mês").assertExists()
        ui.onNodeWithText("Padaria").assertDoesNotExist()
    }
}
