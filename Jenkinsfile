
pipeline {
    agent any

    tools {
        nodejs 'NodeJS-22'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Run Unit Tests') {
            steps {
                dir('backend') {
                    sh 'npm test -- --coverage'
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withCredentials([string(
                    credentialsId: 'sonar-token',
                    variable: 'SONAR_TOKEN'
                )]) {
                    sh '''
                        docker run --rm \
                          -e SONAR_HOST_URL="https://sonarcloud.io" \
                          -e SONAR_TOKEN="$SONAR_TOKEN" \
                          -v "$WORKSPACE:/usr/src" \
                          sonarsource/sonar-scanner-cli
                    '''
                }
            }
        }

        stage('Trivy Filesystem Scan') {
            steps {
                sh '''
                    trivy fs \
                      --scanners vuln,misconfig,secret \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      .
                '''
            }
        }

        stage('Docker Image Build') {
            steps {
                sh '''
                    docker build \
                      -t taskflow:${BUILD_NUMBER} \
                      -f backend/Dockerfile .
                '''
            }
        }

        stage('Trivy Image Scan') {
            steps {
                sh '''
                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      taskflow:${BUILD_NUMBER}
                '''
            }
        }

        stage('Push Image to Docker Hub') {
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-creds',
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh '''
                        set +x

                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin

                        docker tag taskflow:${BUILD_NUMBER} \
                          "$DOCKER_USER/taskflow:${BUILD_NUMBER}"

                        docker push "$DOCKER_USER/taskflow:${BUILD_NUMBER}"

                        docker tag taskflow:${BUILD_NUMBER} \
                          "$DOCKER_USER/taskflow:latest"

                        docker push "$DOCKER_USER/taskflow:latest"

                        docker logout
                    '''
                }
            }
        }

        stage('Build Information') {
            steps {
                sh 'git log -1 --oneline'
                echo 'TaskFlow CI pipeline completed!'
            }
        }
    }

    post {
        success {
            echo 'CI pipeline successful!'
        }

        failure {
            echo 'CI pipeline failed. Check console output.'
        }

        always {
            echo 'TaskFlow CI pipeline execution finished.'
        }
    }
}
