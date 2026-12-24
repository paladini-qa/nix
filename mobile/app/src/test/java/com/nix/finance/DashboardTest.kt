package com.nix.finance

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w390dp-h844dp")
class DashboardTest {
    @get:Rule val ui = createAndroidComposeRule<ComponentActivity>()

    @Test fun demoSharesPeriodAndPrivacyBetweenPanelTransactionsAndDetails() {
        openDemo()
        ui.onNodeWithText("Saldo do mês").assertIsDisplayed()
        ui.onNodeWithText("Academia").assertExists()
        ui.onNodeWithText("Salário").assertDoesNotExist()
        ui.onNodeWithContentDescription("Ocultar valores").performClick()
        ui.onNodeWithText("Ver todas").performClick()
        tab("Transações").assertIsSelected()
        ui.onNodeWithText(monthLabel()).assertExists()
        ui.onNode(hasText("Academia") and hasContentDescription("Valor oculto")).assertExists()
        ui.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("Salário"))
        ui.onNode(hasText("Salário") and hasContentDescription("Valor oculto")).assertExists()
        ui.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("Academia"))
        ui.onNodeWithText("Academia").performClick()
        ui.onNodeWithText("Detalhe de transação").assertExists()
        ui.onNodeWithContentDescription("Valor oculto").assertExists()
        ui.onNodeWithText(money(-12900).replaceFirst('-', '−')).assertDoesNotExist()
        back()
        tab("Transações").assertIsSelected()
        ui.onNodeWithContentDescription("Mostrar valores").performClick()
        ui.onNodeWithText(money(-12900).replaceFirst('-', '−')).assertExists()
        ui.onNodeWithText(monthLabel()).performClick()
        ui.onNodeWithContentDescription("Próximo mês").performClick()
        ui.onNodeWithText("Aplicar mês").performClick()
        ui.onNodeWithText("Nenhuma transação neste mês").assertExists()
        back()
        tab("Painel").assertIsSelected()
        ui.onNodeWithText(monthLabel(1)).assertExists()
        ui.onNodeWithContentDescription("Opções da conta").performClick()
        ui.onNodeWithText("Sair").performClick()
        ui.onNodeWithText("Explorar demonstração").assertExists()
    }

    @Test fun demoKeepsSearchAndFilterAfterSwitchingTabsAndEditing() {
        openDemo()
        tab("Transações").performClick()
        ui.onNodeWithText("Filtros").performClick()
        ui.onNodeWithText("Pendentes").performClick()
        ui.onNodeWithText("Buscar transações").performTextInput("Saúde")
        ui.onNodeWithText("Academia").assertExists()
        ui.onNodeWithText("Internet").assertDoesNotExist()
        tab("Painel").performClick()
        tab("Transações").performClick()
        ui.onNodeWithText("Filtro: Pendentes").assertExists()
        ui.onNodeWithText("Saúde").assertExists()
        ui.onNodeWithText("Academia").performClick()
        ui.onNodeWithText("Editar lançamento").performClick()
        back()
        ui.onNodeWithText("Detalhe de transação").assertExists()
        ui.onNodeWithText("Editar lançamento").performClick()
        ui.onNodeWithText("Academia").performTextReplacement("Pilates")
        ui.onNodeWithText("Salvar lançamento").performScrollTo().performClick()
        ui.onNodeWithText("Pilates").assertExists()
        ui.onNodeWithContentDescription("Voltar").performClick()
        tab("Transações").assertIsSelected()
        ui.onNodeWithText("Saúde").assertExists()
        ui.onNodeWithText("Filtro: Pendentes").assertExists()
        ui.onNodeWithText("Pilates").assertExists()
    }

    @Test fun demoCreatesPendingExpenseAndConfirmsDeletion() {
        openDemo()
        tab("Transações").performClick()
        ui.onNode(hasText("Novo lançamento") or hasContentDescription("Novo lançamento")).performClick()
        ui.onNodeWithText("Valor (R$)").performTextInput("12,30")
        ui.onNodeWithText("Descrição").performTextInput("Padaria")
        ui.onNodeWithText("Categoria").performClick()
        ui.onNodeWithText("Alimentação").performClick()
        ui.onNodeWithText("Forma de pagamento").performClick()
        ui.onNodeWithText("Pix").performClick()
        ui.onNodeWithText("Salvar lançamento").performScrollTo().performClick()
        tab("Transações").assertIsSelected()
        ui.onNodeWithText("Buscar transações").performTextInput("Padaria")
        ui.onNode(hasText("Padaria") and hasAnyAncestor(hasScrollToIndexAction())).performClick()
        ui.onNodeWithText("Pendente").assertExists()
        ui.onNodeWithText("Editar lançamento").performClick()
        ui.onNodeWithText("Excluir lançamento").performScrollTo().performClick()
        ui.onNodeWithText("Cancelar").performClick()
        ui.onNodeWithText("Excluir lançamento").performClick()
        ui.onNodeWithText("Excluir").performClick()
        tab("Transações").assertIsSelected()
        ui.onNodeWithText("Nenhuma transação encontrada").assertExists()
        ui.onNode(hasText("Padaria") and hasAnyAncestor(hasScrollToIndexAction())).assertDoesNotExist()
    }

    private fun openDemo() {
        ui.setContent { NixApp() }
        ui.onNodeWithText("Explorar demonstração").performClick()
    }

    private fun tab(label: String) = ui.onNode(hasText(label) and hasClickAction())

    private fun back() = ui.runOnIdle { ui.activity.onBackPressedDispatcher.onBackPressed() }

    private fun monthLabel(offset: Long = 0) = YearMonth.now().plusMonths(offset)
        .format(DateTimeFormatter.ofPattern("MMMM yyyy", brazil)).replaceFirstChar { it.uppercase() }
}
