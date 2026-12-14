package com.nix.finance

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate
import java.time.YearMonth

class FinanceModel : ViewModel() {
    private val api = Supabase()
    val configured get() = api.configured
    var ledger by mutableStateOf<Ledger?>(null)
        private set
    var month by mutableStateOf(YearMonth.now())
        private set
    var demo by mutableStateOf(false)
        private set
    var busy by mutableStateOf(false)
        private set
    var message by mutableStateOf<String?>(null)
        private set
    var editing by mutableStateOf<Entry?>(null)
        private set

    fun dismiss() { message = null }

    private fun runRequest(login: Boolean = false, block: suspend () -> Unit) {
        if (busy) return
        busy = true
        message = null
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: RequestError) {
                message = when {
                    login && e.status in listOf(400, 401) -> "Confira seu e-mail e senha."
                    e.status == 401 -> {
                        clear()
                        "Sessão expirada. Entre novamente."
                    }
                    e.status == 409 -> "O lançamento mudou. Recarregue os dados antes de continuar."
                    e.status == 429 -> "Muitas tentativas. Aguarde um pouco."
                    else -> "Não foi possível concluir a operação (HTTP ${e.status})."
                }
            } catch (_: IOException) {
                message = "Falha na conexão. Confira os dados antes de tentar novamente."
            } catch (_: Exception) {
                message = "Não foi possível processar os dados. Tente recarregar."
            } finally {
                busy = false
            }
        }
    }

    fun signIn(email: String, password: String) = runRequest(login = true) {
        ledger = withContext(Dispatchers.IO) {
            api.login(email.trim(), password)
            api.load()
        }
    }

    fun tryDemo() {
        if (busy) return
        demo = true
        message = null
        ledger = demoLedger(month)
    }

    fun reload() = runRequest {
        if (!demo) ledger = withContext(Dispatchers.IO) { api.load() }
        message = "Dados atualizados"
    }

    private fun clear() {
        ledger = null
        editing = null
        demo = false
        month = YearMonth.now()
    }

    fun signOut() = runRequest {
        val remote = !demo
        clear()
        if (remote) withContext(Dispatchers.IO) { runCatching { api.logout() } }
    }

    fun select(period: YearMonth) {
        if (!busy && period >= YearMonth.of(2026, 1)) month = period
    }

    fun edit(entry: Entry?) {
        if (!busy) editing = entry
    }

    fun begin() {
        val date = if (month == YearMonth.now()) LocalDate.now() else month.atDay(1)
        edit(Entry(title = "", cents = 0, date = date, income = false, category = "", method = ""))
    }

    fun save(entry: Entry, delete: Boolean = false) = runRequest {
        val current = requireNotNull(ledger)
        val create = current.entries.none { it.id == entry.id }
        require(entry.editable && entry.id == editing?.id && (!delete || !create))
        val result = if (demo) entry else withContext(Dispatchers.IO) { api.write(entry, create, delete) }
        ledger = current.update(result, delete)
        if (!delete) month = YearMonth.from(result.reportDate)
        editing = null
        message = if (delete) "Lançamento excluído" else "Lançamento salvo"
    }
}
