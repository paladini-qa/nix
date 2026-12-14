package com.nix.finance

import org.json.JSONArray
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

class RequestError(val status: Int) : Exception()

fun interface Transport {
    fun send(path: String, verb: String, body: JSONObject?, access: String): String
}

private object Https : Transport {
    override fun send(path: String, verb: String, body: JSONObject?, access: String): String {
        val connection = URL(BuildConfig.SUPABASE_URL + path).openConnection() as HttpsURLConnection
        try {
            connection.connectTimeout = 10000
            connection.readTimeout = 20000
            connection.instanceFollowRedirects = false
            connection.requestMethod = verb
            connection.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY)
            if (access.isNotEmpty()) {
                connection.setRequestProperty("Authorization", "Bearer $access")
            }
            if (verb != "GET" && path.startsWith("/rest/")) {
                connection.setRequestProperty("Prefer", "return=representation")
            }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.bufferedWriter().use { it.write(body.toString()) }
            }
            if (connection.responseCode !in 200..299) throw RequestError(connection.responseCode)
            return connection.inputStream.bufferedReader().use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }
}

/** All calls run serially on Dispatchers.IO. The client never uses a privileged key. */
class Supabase(private val transport: Transport = Https) {
    val configured get() = BuildConfig.SUPABASE_URL.isNotBlank() && BuildConfig.SUPABASE_ANON_KEY.isNotBlank()
    private var access = ""
    private var refresh = ""
    private var expires = 0L
    private var user = ""

    private fun request(path: String, verb: String = "GET", body: JSONObject? = null): String {
        val token = if (path.startsWith("/auth/v1/token")) "" else access
        return transport.send(path, verb, body, token)
    }

    fun login(email: String, password: String) {
        authenticate("password", JSONObject().put("email", email).put("password", password))
    }

    private fun authenticate(grant: String, body: JSONObject) {
        val response = JSONObject(request("/auth/v1/token?grant_type=$grant", "POST", body))
        user = response.getJSONObject("user").getString("id")
        access = response.getString("access_token")
        refresh = response.getString("refresh_token")
        expires = System.currentTimeMillis() + response.getLong("expires_in") * 1000
    }

    private fun authorize() {
        if (refresh.isEmpty()) throw RequestError(401)
        if (System.currentTimeMillis() + 60000 >= expires) {
            try {
                authenticate("refresh_token", JSONObject().put("refresh_token", refresh))
            } catch (error: RequestError) {
                if (error.status == 400) throw RequestError(401)
                throw error
            }
        }
    }

    fun logout() {
        try {
            if (access.isNotEmpty()) request("/auth/v1/logout?scope=local", "POST")
        } finally {
            access = ""
            refresh = ""
            user = ""
            expires = 0
        }
    }

    fun load(): Ledger {
        authorize()
        val prefs = request("/rest/v1/user_settings?user_id=eq.$user&select=categories_income,categories_expense,payment_methods,payment_method_configs")
        val ledger = settings(JSONArray(prefs).optJSONObject(0))
        val entries = mutableListOf<Entry>()
        val fields = "*,recurring_transactions(frequency),splited_transactions(due_date,amount,is_paid)," +
            "recurring_overrides(override_date,amount,is_paid)"
        val query = "/rest/v1/transactions?select=$fields&user_id=eq.$user&date=gte.2026-01-01&order=date.desc,id.desc&limit=500"
        var cursor = ""
        while (true) {
            val page = JSONArray(request(query + cursor))
            if (page.length() == 0) break
            for (i in 0 until page.length()) entries.add(readEntry(page.getJSONObject(i)))
            val last = entries.last()
            cursor = "&or=(date.lt.${last.date},and(date.eq.${last.date},id.lt.${last.id}))"
        }
        return ledger.copy(entries = entries)
    }

    fun write(item: Entry, create: Boolean, delete: Boolean): Entry {
        require(item.editable)
        authorize()
        val path = "/rest/v1/transactions"
        val target = "$path?id=eq.${item.id}&user_id=eq.$user&status=eq.a_vista&related_transaction_id=is.null&or=(is_shared.is.null,is_shared.eq.false)"
        val result = when {
            delete -> request(target, "DELETE")
            create -> request(path, "POST", item.payload().put("id", item.id).put("user_id", user))
            else -> request(target, "PATCH", item.payload())
        }
        val rows = JSONArray(result)
        if (rows.length() != 1) throw RequestError(409)
        return readEntry(rows.getJSONObject(0))
    }
}
