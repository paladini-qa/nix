package com.nix.finance

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel

val violet = Color(0xFF7548F8)
val lavender = Color(0xFFA78BFA)
val midnight = Color(0xFF171324)
val cloud = Color(0xFFF5F3FF)
val corners = RoundedCornerShape(20.dp)
val controlShape = RoundedCornerShape(12.dp)
private val day = lightColorScheme(
    primary = Color(0xFF6234D6), background = cloud, surface = Color.White, onSurface = midnight,
    onBackground = midnight, onPrimary = Color.White, primaryContainer = Color(0xFFECE5FF),
    onPrimaryContainer = Color(0xFF5126BA), onSurfaceVariant = Color(0xFF5F566D),
    surfaceVariant = Color(0xFFF0EBF9), outline = Color(0xFF817690), outlineVariant = Color(0xFFDED5EE),
)
private val night = darkColorScheme(
    primary = lavender, background = midnight, surface = Color(0xFF201A2D), onSurface = cloud,
    onBackground = cloud, onPrimary = midnight, primaryContainer = Color(0xFF362865),
    onPrimaryContainer = cloud, onSurfaceVariant = Color(0xFFBDB5CF), surfaceVariant = Color(0xFF2B2438),
    outline = Color(0xFF817690), outlineVariant = Color(0xFF393148),
)

private val inter = FontFamily(
    Font(R.font.inter_regular),
    Font(R.font.inter_semibold, FontWeight.SemiBold),
)
private val sora = FontFamily(Font(R.font.sora_bold, FontWeight.Bold))
private val defaultType = Typography()
private val orbitType = Typography(
    displaySmall = defaultType.displaySmall.copy(fontFamily = sora, fontWeight = FontWeight.Bold),
    headlineSmall = defaultType.headlineSmall.copy(fontFamily = sora, fontWeight = FontWeight.Bold),
    titleLarge = defaultType.titleLarge.copy(fontFamily = sora, fontWeight = FontWeight.Bold),
    titleMedium = defaultType.titleMedium.copy(fontFamily = inter, fontWeight = FontWeight.SemiBold),
    bodyLarge = defaultType.bodyLarge.copy(fontFamily = inter),
    bodyMedium = defaultType.bodyMedium.copy(fontFamily = inter),
    bodySmall = defaultType.bodySmall.copy(fontFamily = inter),
    labelLarge = defaultType.labelLarge.copy(fontFamily = inter, fontWeight = FontWeight.SemiBold),
    labelMedium = defaultType.labelMedium.copy(fontFamily = inter, fontWeight = FontWeight.SemiBold),
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { NixApp() }
    }
}

@Composable
fun NixApp(model: FinanceModel = viewModel()) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) night else day, typography = orbitType) {
        val snackbar = remember { SnackbarHostState() }
        val message = model.message
        LaunchedEffect(message) {
            if (message != null) {
                snackbar.showSnackbar(message)
                model.dismiss()
            }
        }
        val ledger = model.ledger
        if (ledger == null) {
            Scaffold(
                modifier = Modifier.imePadding(),
                snackbarHost = { SnackbarHost(snackbar) },
            ) { padding ->
                Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.TopCenter) {
                    Box(Modifier.widthIn(max = 640.dp).fillMaxSize()) { Login(model) }
                    if (model.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                }
            }
        } else {
            LedgerScreens(model, ledger, snackbar)
        }
    }
}

@Composable
fun Brand(size: Dp = 34.dp) {
    val tint = MaterialTheme.colorScheme.primary
    Row(verticalAlignment = Alignment.CenterVertically) {
        Canvas(Modifier.size(size)) {
            val d = this.size.width
            repeat(4) {
                drawArc(tint, it * 90f + 10, 70f, false, Offset(.1f*d, .1f*d), Size(.8f*d, .8f*d),
                    style = Stroke(.115f*d, cap = StrokeCap.Round))
            }
            val star = Path().apply {
                moveTo(.5f*d, .27f*d)
                quadraticTo(.54f*d, .46f*d, .73f*d, .5f*d)
                quadraticTo(.54f*d, .54f*d, .5f*d, .73f*d)
                quadraticTo(.46f*d, .54f*d, .27f*d, .5f*d)
                quadraticTo(.46f*d, .46f*d, .5f*d, .27f*d)
            }
            drawPath(star, tint)
        }
        Spacer(Modifier.width(8.dp))
        Text("Nix", fontSize = (size.value * .82f).sp, letterSpacing = (-1).sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun Login(model: FinanceModel) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val active = !model.busy && model.configured
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(colors.primaryContainer, colors.background)))
            .verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Brand(52.dp)
        Spacer(Modifier.height(32.dp))
        Text("Suas finanças", fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold)
        Text("na palma da mão.", fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold, color = colors.primary)
        Spacer(Modifier.height(24.dp))
        Surface(shape = corners, shadowElevation = 2.dp) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Entrar no Nix", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                if (!model.configured) {
                    Text("Esta instalação está sem conexão configurada com o Supabase. Explore a demonstração.")
                } else {
                    OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), enabled = active,
                        label = { Text("E-mail") }, singleLine = true, shape = corners,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email))
                    OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), enabled = active,
                        label = { Text("Senha") }, singleLine = true, shape = corners,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        visualTransformation = PasswordVisualTransformation())
                    Button({ model.signIn(email, password) }, Modifier.fillMaxWidth().heightIn(min = 50.dp),
                        enabled = active && email.isNotBlank() && password.isNotEmpty()) {
                        Text(if (model.busy) "Entrando…" else "Entrar")
                    }
                }
                TextButton(model::tryDemo, Modifier.fillMaxWidth(), enabled = !model.busy) { Text("Explorar demonstração") }
            }
        }
    }
}
